// Web Audio engine: sampled grand piano (Salamander), Rhodes, supersaw lead, pads with
// sidechain pump, drum kit, hall reverb, tempo-synced delay and game SFX.
window.MT = window.MT || {};

(function () {
  const NOTE_MAP = {
    C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, Fb: 4,
    'E#': 5, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9,
    'A#': 10, Bb: 10, B: 11, Cb: -1, 'B#': 12
  };
  const MAX_VOICES = 64;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function noteToMidi(note) {
    if (typeof note === 'number') return note;
    const m = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(String(note).trim());
    if (!m) return 60;
    const semi = NOTE_MAP[m[1].toUpperCase() + m[2]];
    if (semi === undefined) throw new Error(`Unknown note: ${note}`);
    return (parseInt(m[3], 10) + 1) * 12 + semi;
  }

  const midiToFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.head.appendChild(s);
    });
  }

  class AudioEngine {
    // Pass an OfflineAudioContext to render a mix without speakers.
    constructor(ctx = null) {
      this.ctx = null;
      this.voices = new Set();
      this.zones = [];
      this.pianoReady = false;
      this.previewTimer = null;
      this.previewSongId = null;
      this._clockOffset = null;
      this.songLevel = 1;
      if (ctx) {
        this.ctx = ctx;
        this._buildGraph();
      }
    }

    ensureContext() {
      if (!this.ctx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        this.ctx = new Ctx({ latencyHint: 'interactive' });
        this._buildGraph();
        this.applySettings();
      }
      if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
        this._clockOffset = null;
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    /**
     * Resolves once the audio clock really moves, or after a second. A device can take a few hundred
     * milliseconds to start, and a song begun before that has its first beats out of step.
     */
    clockRunning() {
      const ctx = this.ensureContext();
      if (!ctx) return Promise.resolve();
      const from = ctx.currentTime;
      const giveUp = performance.now() + 1000;
      return new Promise((resolve) => {
        const look = () => {
          if (ctx.currentTime !== from || performance.now() > giveUp) resolve();
          else setTimeout(look, 15);
        };
        look();
      });
    }

    // ==================== PIANO SAMPLES ====================
    /** Loads and decodes the sample set once. Resolves to true when the real piano is playable. */
    loadPiano() {
      if (!this._pianoPromise) {
        this._pianoPromise = this._loadPiano().catch(() => false);
      }
      return this._pianoPromise;
    }

    async _loadPiano() {
      if (!window.MT.PIANO_SAMPLES) await loadScript('js/piano-samples.js');
      const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const dec = new Off(2, 1, 48000);
      const entries = Object.entries(window.MT.PIANO_SAMPLES);
      const zones = await Promise.all(entries.map(async ([midi, b64]) => {
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const raw = await new Promise((res, rej) => dec.decodeAudioData(bytes.buffer, res, rej));
        return this._makeZone(+midi, raw);
      }));
      this.zones = zones.sort((a, b) => a.midi - b.midi);
      window.MT.PIANO_SAMPLES = null; // free the base64 copy
      this.pianoReady = true;
      return true;
    }

    // The mp3s start with ~35-40 ms of encoder silence: cut it so a tap sounds immediately.
    _makeZone(midi, raw) {
      const L = raw.getChannelData(0);
      const R = raw.getChannelData(raw.numberOfChannels > 1 ? 1 : 0);
      const rate = raw.sampleRate;
      let peak = 0;
      for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
      let on = 0;
      while (on < L.length && Math.max(Math.abs(L[on]), Math.abs(R[on])) < peak * 0.03) on++;
      on = Math.max(0, on - Math.floor(rate * 0.0015));

      const len = L.length - on;
      const buf = this._offlineBuffer(2, len, rate);
      const fadeIn = Math.floor(rate * 0.001);
      const fadeOut = Math.floor(rate * 0.35);
      const rmsLen = Math.min(len, Math.floor(rate * 0.4));
      let energy = 0;
      [L, R].forEach((srcCh, ch) => {
        const out = buf.getChannelData(ch);
        for (let i = 0; i < len; i++) {
          let v = srcCh[on + i];
          if (i < fadeIn) v *= i / fadeIn;
          if (i > len - fadeOut) v *= (len - i) / fadeOut;
          out[i] = v;
          if (i < rmsLen) energy += v * v;
        }
      });
      // Even out the level between notes, mostly lifting the thin top octaves
      const rms = Math.sqrt(energy / (rmsLen * 2)) || 0.05;
      return { midi, buf, norm: clamp(Math.pow(0.085 / rms, 0.72), 0.7, 2.7) };
    }

    _offlineBuffer(channels, length, rate) {
      if (typeof AudioBuffer === 'function') {
        try {
          return new AudioBuffer({ numberOfChannels: channels, length, sampleRate: rate });
        } catch (e) {}
      }
      return this.ensureContext().createBuffer(channels, length, rate);
    }

    _zoneFor(midi) {
      let best = null;
      for (const z of this.zones) {
        if (!best || Math.abs(z.midi - midi) < Math.abs(best.midi - midi)) best = z;
      }
      return best;
    }

    // ==================== MIX GRAPH ====================
    _buildGraph() {
      const ctx = this.ctx;
      const gain = (v) => {
        const g = ctx.createGain();
        g.gain.value = v;
        return g;
      };

      // One compressor only: each one adds ~6 ms of look-ahead latency.
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -13;
      comp.knee.value = 12;
      comp.ratio.value = 5;
      comp.attack.value = 0.004;
      comp.release.value = 0.16;

      this.masterGain = gain(0.85);
      this.musicBus = gain(1);   // everything that belongs to the song (faded on fail / preview end)
      this.melodyBus = gain(1);
      this.bgmBus = gain(0.7);
      this.pumpBus = gain(1);    // sidechained pads and bass
      this.drumBus = gain(0.7);
      this.sfxBus = gain(0.8);

      this.melodyBus.connect(this.musicBus);
      this.pumpBus.connect(this.bgmBus);
      this.bgmBus.connect(this.musicBus);
      this.drumBus.connect(this.musicBus);
      this.musicBus.connect(comp);
      this.sfxBus.connect(comp);

      // Hall reverb
      const conv = ctx.createConvolver();
      conv.buffer = this._hallImpulse(ctx, 2.3);
      this.reverbReturn = gain(0.3);
      this.reverbSend = gain(1);
      const drySfx = gain(0.4);
      const dryBgm = gain(0.65);
      this.melodyBus.connect(this.reverbSend);
      this.bgmBus.connect(dryBgm);
      dryBgm.connect(this.reverbSend);
      this.sfxBus.connect(drySfx);
      drySfx.connect(this.reverbSend);
      this.reverbSend.connect(conv);
      conv.connect(this.reverbReturn);
      this.reverbReturn.connect(comp);

      // Ping-pong delay for the synth lead
      this.delaySend = gain(0.26);
      this.delayL = ctx.createDelay(1.5);
      this.delayR = ctx.createDelay(1.5);
      const fb = gain(0.36);
      const damp = ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = 3200;
      const merge = ctx.createChannelMerger(2);
      this.delaySend.connect(damp);
      damp.connect(this.delayL);
      this.delayL.connect(this.delayR);
      this.delayR.connect(fb);
      fb.connect(this.delayL);
      this.delayL.connect(merge, 0, 0);
      this.delayR.connect(merge, 0, 1);
      merge.connect(this.musicBus);
      this.setTempo(2);

      comp.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);

      this.noiseBuffer = this._noiseBuffer(ctx, 1);
    }

    // Stereo hall: sparse early reflections, then an exponential tail that darkens as it decays.
    _hallImpulse(ctx, seconds) {
      const rate = ctx.sampleRate;
      const len = Math.floor(rate * seconds);
      const ir = ctx.createBuffer(2, len, rate);
      const early = [[0.011, 0.5], [0.019, 0.42], [0.027, 0.34], [0.038, 0.3], [0.053, 0.24], [0.071, 0.18]];
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (const [t, a] of early) {
          d[Math.floor(rate * (t + (ch ? 0.0023 : 0)))] += a * (ch ? -1 : 1);
        }
        let lp = 0;
        const start = Math.floor(rate * 0.02);
        for (let i = start; i < len; i++) {
          const t = (i - start) / rate;
          const coef = clamp(0.55 - t * 0.17, 0.12, 0.55);
          lp += (Math.random() * 2 - 1 - lp) * coef;
          const build = Math.min(1, t / 0.03);
          d[i] += lp * build * Math.exp(-t * 3.1) * 0.5;
        }
      }
      return ir;
    }

    _noiseBuffer(ctx, seconds) {
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return buf;
    }

    applySettings() {
      if (!this.ctx) return;
      const s = window.MT.Store.getSettings();
      const t = this.ctx.currentTime;
      const level = this.songLevel;
      const bgm = (0.2 + s.bgmVol * 0.72) * level;
      this.masterGain.gain.setTargetAtTime(s.muted ? 0 : clamp(s.masterVol, 0, 1), t, 0.02);
      this.melodyBus.gain.setTargetAtTime(level, t, 0.02);
      this.bgmBus.gain.setTargetAtTime(bgm, t, 0.02);
      this.drumBus.gain.setTargetAtTime(bgm, t, 0.02);
      this.reverbReturn.gain.setTargetAtTime(s.reverb ? 0.3 : 0.02, t, 0.03);
    }

    /** Slow, thinly written songs are turned up so every song sounds about equally loud. */
    setSongLevel(level = 1) {
      this.songLevel = level;
      this.applySettings();
    }

    setTempo(bps) {
      if (!this.ctx) return;
      const d = clamp(0.75 / bps, 0.12, 0.7);
      this.delayL.delayTime.setTargetAtTime(d, this.ctx.currentTime, 0.05);
      this.delayR.delayTime.setTargetAtTime(d, this.ctx.currentTime, 0.05);
    }

    // ==================== CLOCK ====================
    getTime() {
      return this.ctx ? this.ctx.currentTime : performance.now() / 1000;
    }

    /**
     * Converts a performance.now() stamp to AudioContext time. currentTime advances in blocks and
     * can jump, so the offset is averaged; that also matches what a tap gets from getTime().
     */
    ctxTimeAt(perfMs) {
      if (!this.ctx) return perfMs / 1000;
      const sample = this.ctx.currentTime - performance.now() / 1000;
      if (this._clockOffset === null || Math.abs(sample - this._clockOffset) > 0.06) {
        this._clockOffset = sample;
        this._clockSamples = 1;
      } else {
        this._clockSamples = Math.min(60, this._clockSamples + 1);
        this._clockOffset += (sample - this._clockOffset) / this._clockSamples;
      }
      return perfMs / 1000 + this._clockOffset;
    }

    // ==================== VOICES ====================
    _track(when, sources, gainNode) {
      const voice = {
        when,
        stop: (tau = 0.08) => {
          const t = this.ctx.currentTime;
          try {
            if (when > t) {
              gainNode.disconnect();
              sources.forEach((s) => s.stop());
              return;
            }
            const g = gainNode.gain;
            if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t);
            else {
              const v = g.value;
              g.cancelScheduledValues(t);
              g.setValueAtTime(v, t);
            }
            g.setTargetAtTime(0, t, tau);
            sources.forEach((s) => s.stop(t + tau * 7));
          } catch (e) {}
        }
      };
      this.voices.add(voice);
      sources[0].onended = () => this.voices.delete(voice);
      if (this.voices.size > MAX_VOICES) {
        const oldest = this.voices.values().next().value;
        this.voices.delete(oldest);
        oldest.stop(0.03);
      }
      return voice;
    }

    /** Fades out everything that is sounding or scheduled. */
    cutMusic(tau = 0.09) {
      for (const v of [...this.voices]) v.stop(tau);
      this.voices.clear();
    }

    _resolveVoice(songVoice) {
      const pref = window.MT.Store ? window.MT.Store.getSettings().instrument : 'auto';
      return pref && pref !== 'auto' ? pref : songVoice || 'grand';
    }

    /** Plays the note(s) of one tile. Returns { release() } for letting go of a hold early. */
    playMelody(notes, opts = {}) {
      const ctx = this.ensureContext();
      if (!ctx) return { release() {} };
      const list = (Array.isArray(notes) ? notes : [notes]).filter((n) => n != null);
      const voice = this._resolveVoice(opts.voice);
      const dur = Math.max(0.12, opts.duration ?? 0.6);
      const when = Math.max(ctx.currentTime, opts.when ?? 0);
      const vel = (opts.velocity ?? 0.9) / Math.pow(list.length || 1, 0.35);
      const hold = !!opts.isHold;
      const handles = list.map((n) => {
        const midi = noteToMidi(n);
        if (voice === 'rhodes') return this._rhodes(midi, vel, dur, hold, when);
        if (voice === 'edm') return this._lead(midi, vel, dur, hold, when);
        // Give scored runs a shorter release so consecutive sixteenths stay distinct.
        const ring = opts.preserveScore ? clamp(dur * 1.12, 0.15, 3) : clamp(dur * 1.7, 0.5, 3);
        return this._piano(midi, vel, hold ? dur + 0.15 : ring, when, this.melodyBus);
      });
      // As with the pedal down, a piano note rings on when the key is let go early
      const synth = voice === 'rhodes' || voice === 'edm';
      return { release: () => synth && handles.forEach((h) => h.stop(0.11)) };
    }

    _piano(midi, vel, dur, when, dest) {
      const zone = this._zoneFor(midi);
      if (!zone) return this._synthPiano(midi, vel, dur, when, dest);
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = zone.buf;
      src.playbackRate.value = Math.pow(2, (midi - zone.midi) / 12);

      // Softer playing is darker, not just quieter
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = 0.3;
      lp.frequency.value = Math.min(18000, 1100 + midiToFreq(midi) * 1.5 + 15000 * vel * vel);

      const g = ctx.createGain();
      const tau = midi > 88 ? 0.3 : 0.13;
      g.gain.setValueAtTime(1.15 * zone.norm * Math.pow(vel, 1.25), when);
      g.gain.setTargetAtTime(0, when + dur, tau);
      src.connect(lp);
      lp.connect(g);
      g.connect(dest);
      src.start(when);
      src.stop(when + dur + tau * 7);
      return this._track(when, [src], g);
    }

    // Only used until the samples have loaded (or if they cannot be loaded).
    _synthPiano(midi, vel, dur, when, dest) {
      const ctx = this.ctx;
      const f = midiToFreq(midi);
      const end = when + Math.max(dur, clamp(2.2 - (midi - 48) * 0.03, 0.5, 2.6));
      const g = ctx.createGain();
      const peak = 0.26 * vel;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(peak, when + 0.004);
      g.gain.exponentialRampToValueAtTime(peak * 0.42, when + 0.16);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(Math.min(11000, f * 8), when);
      lp.frequency.exponentialRampToValueAtTime(Math.max(700, f * 2.2), when + 0.3);
      const oscs = [['triangle', 1, 1], ['sine', 2.001, 0.4], ['sawtooth', 1.0015, 0.12]].map(([type, r, a]) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = f * r;
        const og = ctx.createGain();
        og.gain.value = a;
        o.connect(og);
        og.connect(lp);
        o.start(when);
        o.stop(end + 0.05);
        return o;
      });
      lp.connect(g);
      g.connect(dest);
      return this._track(when, oscs, g);
    }

    // Two-operator electric piano: a 1:1 body plus a short high "tine" strike.
    _rhodes(midi, vel, dur, hold, when) {
      const ctx = this.ctx;
      const f = midiToFreq(midi);
      const len = hold ? dur + 0.3 : clamp(dur * 1.8, 0.7, 2.6);
      const end = when + len + 0.5;
      const g = ctx.createGain();
      const peak = 0.3 * Math.pow(vel, 1.1);
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(peak, when + 0.003);
      g.gain.setTargetAtTime(peak * 0.42, when + 0.01, 0.35);
      g.gain.setTargetAtTime(0, when + len, 0.12);

      const car = ctx.createOscillator();
      car.frequency.value = f;
      const mod = (ratio, index, floor, tau) => {
        const m = ctx.createOscillator();
        m.frequency.value = f * ratio;
        const mg = ctx.createGain();
        mg.gain.setValueAtTime(f * index, when);
        mg.gain.setTargetAtTime(f * floor, when, tau);
        m.connect(mg);
        mg.connect(car.frequency);
        return m;
      };
      const body = mod(1, 1.5 * vel, 0.35, 0.28);
      const tine = mod(f * 14 < 17000 ? 14 : 7, 0.9 * vel, 0, 0.045);
      const second = ctx.createOscillator();
      second.frequency.value = f * 1.0025;
      const sg = ctx.createGain();
      sg.gain.value = 0.35;
      second.connect(sg);
      sg.connect(g);
      car.connect(g);
      const pan = ctx.createStereoPanner();
      pan.pan.value = clamp((midi - 76) / 40, -0.45, 0.45);
      g.connect(pan);
      pan.connect(this.melodyBus);
      pan.connect(this.delaySend);
      const all = [car, body, tine, second];
      all.forEach((o) => { o.start(when); o.stop(end); });
      return this._track(when, all, g);
    }

    // Supersaw pluck / lead with stereo spread
    _lead(midi, vel, dur, hold, when) {
      const ctx = this.ctx;
      const f = midiToFreq(midi);
      const len = hold ? dur + 0.1 : clamp(dur * 1.1, 0.22, 1.1);
      const end = when + len + 0.7;
      const g = ctx.createGain();
      const peak = 0.105 * vel;
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(peak, when + 0.004);
      g.gain.setTargetAtTime(peak * (hold ? 0.68 : 0.4), when + 0.02, 0.09);
      g.gain.setTargetAtTime(0, when + len, 0.09);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = 1.6;
      lp.frequency.setValueAtTime(Math.min(15000, f * 13), when);
      lp.frequency.setTargetAtTime(Math.max(1500, f * 3.4), when + 0.01, 0.11);
      const oscs = [];
      [[-15, -0.75], [-6, 0.45], [0, 0], [7, -0.45], [16, 0.75]].forEach(([cents, p]) => {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = cents;
        const pan = ctx.createStereoPanner();
        pan.pan.value = p;
        o.connect(pan);
        pan.connect(lp);
        oscs.push(o);
      });
      const sub = ctx.createOscillator();
      sub.type = 'triangle';
      sub.frequency.value = f / 2;
      sub.connect(lp);
      oscs.push(sub);
      lp.connect(g);
      g.connect(this.melodyBus);
      g.connect(this.delaySend);
      oscs.forEach((o) => { o.start(when); o.stop(end); });
      return this._track(when, oscs, g);
    }

    _bell(midi, vel, dur, when, dest) {
      const ctx = this.ctx;
      const f = midiToFreq(midi);
      const end = when + Math.max(dur, 1.4);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(0.2 * vel, when + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      const oscs = [[1, 1, 1.4], [2.76, 0.3, 0.5], [5.4, 0.14, 0.18]].map(([r, a, d]) => {
        const o = ctx.createOscillator();
        o.frequency.value = f * r;
        const og = ctx.createGain();
        og.gain.setValueAtTime(a, when);
        og.gain.exponentialRampToValueAtTime(0.0008, when + d);
        o.connect(og);
        og.connect(g);
        o.start(when);
        o.stop(end);
        return o;
      });
      g.connect(dest);
      return this._track(when, oscs, g);
    }

    /** Backing harmony, scheduled on AudioContext time. */
    playAccomp(notes, opts = {}) {
      const ctx = this.ensureContext();
      if (!ctx || !notes || !notes.length) return;
      const when = Math.max(ctx.currentTime, opts.when ?? 0);
      const dur = opts.duration ?? 0.8;
      const vel = opts.velocity ?? 0.44;
      const synth = opts.style === 'pad' || opts.style === 'edm';
      const scale = 1 / Math.pow(notes.length, 0.3);
      for (const n of notes) {
        const midi = noteToMidi(n);
        if (!synth) this._piano(midi, vel * scale, dur * 1.08, when, this.bgmBus);
        else if (midi < 45) this._bass(midi, vel, dur, when);
        else this._pad(midi, vel * scale, dur, when);
      }
    }

    _pad(midi, vel, dur, when) {
      const ctx = this.ctx;
      const f = midiToFreq(midi);
      const g = ctx.createGain();
      const peak = 0.17 * vel;
      const attack = Math.min(0.05, dur * 0.12);
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(peak, when + attack);
      g.gain.setTargetAtTime(peak * 0.7, when + attack, 0.5);
      g.gain.setTargetAtTime(0, when + dur, 0.09);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = 0.7;
      lp.frequency.setValueAtTime(900 + 2600 * vel, when);
      lp.frequency.setTargetAtTime(1000 + 900 * vel, when + 0.03, 0.4);
      const oscs = [[-10, -0.6], [10, 0.6], [2, 0]].map(([cents, p]) => {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = cents;
        const pan = ctx.createStereoPanner();
        pan.pan.value = p;
        o.connect(pan);
        pan.connect(lp);
        o.start(when);
        o.stop(when + dur + 0.6);
        return o;
      });
      lp.connect(g);
      g.connect(this.pumpBus);
      this._track(when, oscs, g);
    }

    _bass(midi, vel, dur, when) {
      const ctx = this.ctx;
      const f = midiToFreq(midi);
      const g = ctx.createGain();
      const peak = 0.36 * vel;
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(peak, when + 0.008);
      g.gain.setTargetAtTime(peak * 0.75, when + 0.02, 0.2);
      g.gain.setTargetAtTime(0, when + dur * 0.95, 0.04);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = 2;
      lp.frequency.setValueAtTime(900, when);
      lp.frequency.setTargetAtTime(260, when, 0.09);
      const oscs = [['sine', 1, 1], ['sawtooth', 1, 0.42], ['sawtooth', 2.004, 0.16]].map(([type, r, a]) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = f * r;
        const og = ctx.createGain();
        og.gain.value = a;
        o.connect(og);
        og.connect(type === 'sine' ? g : lp);
        o.start(when);
        o.stop(when + dur + 0.35);
        return o;
      });
      lp.connect(g);
      g.connect(this.pumpBus);
      this._track(when, oscs, g);
    }

    // ==================== DRUMS ====================
    playDrum(type, vel = 0.75, at) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = Math.max(ctx.currentTime, at ?? 0);
      if (type === 'kick') {
        this._drumTone(t, 175, 47, 0.05, 0.6 * vel, 0.3, 'sine');
        this._drumNoise(t, 'highpass', 3000, 0.09 * vel, 0.012);
        const p = this.pumpBus.gain; // sidechain pump
        p.cancelScheduledValues(t);
        p.setTargetAtTime(1 - 0.62 * vel, t, 0.006);
        p.setTargetAtTime(1, t + 0.05, 0.095);
      } else if (type === 'snare') {
        this._drumTone(t, 235, 165, 0.03, 0.2 * vel, 0.11, 'triangle');
        this._drumNoise(t, 'highpass', 1700, 0.26 * vel, 0.17);
      } else if (type === 'clap') {
        [0, 0.011, 0.023].forEach((d, i) => this._drumNoise(t + d, 'bandpass', 1500, 0.34 * vel, i === 2 ? 0.17 : 0.014));
      } else if (type === 'hat') {
        this._drumNoise(t, 'highpass', 8500, 0.13 * vel, 0.04);
      } else if (type === 'ohat') {
        this._drumNoise(t, 'highpass', 7800, 0.13 * vel, 0.2);
      }
    }

    _drumTone(t, from, to, sweep, amp, dur, type, dest = this.drumBus) {
      const ctx = this.ctx;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(from, t);
      o.frequency.exponentialRampToValueAtTime(to, t + sweep * 2);
      g.gain.setValueAtTime(amp, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(dest);
      o.start(t);
      o.stop(t + dur + 0.02);
      this._track(t, [o], g);
    }

    _drumNoise(t, filter, freq, amp, dur, dest = this.drumBus) {
      const ctx = this.ctx;
      const s = ctx.createBufferSource();
      s.buffer = this.noiseBuffer;
      const f = ctx.createBiquadFilter();
      f.type = filter;
      f.frequency.value = freq;
      f.Q.value = 0.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(amp, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f);
      f.connect(g);
      g.connect(dest);
      s.start(t, Math.random() * 0.6);
      s.stop(t + dur + 0.02);
      this._track(t, [s], g);
    }

    // ==================== GAME SFX ====================
    /** The song stops dead and a fist lands on the low keys. */
    /** A soft, unpitched thud: the song goes on, so a wrong tap must not clash with it. */
    playMiss() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      this._drumTone(ctx.currentTime + 0.005, 110, 45, 0.06, 0.2, 0.16, 'sine', this.sfxBus);
    }

    _chime(notes, vel, gap) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      notes.forEach((m, i) => this._bell(m, vel, 1.2, ctx.currentTime + i * gap, this.sfxBus));
    }

    playStar() {
      this._chime([76, 81, 85, 88], 0.6, 0.06);
    }

    playCrown() {
      this._chime([74, 78, 81, 86, 90, 93], 0.66, 0.055);
    }

    playAward(step) {
      this._chime([[79, 84], [81, 86], [84, 91]][step] || [84], 0.6, 0.05);
    }

    playTick(isGo = false) {
      this._chime(isGo ? [86, 93] : [74], isGo ? 0.8 : 0.6, 0.02);
    }

    playUiClick() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      this._drumTone(ctx.currentTime, 1250, 760, 0.015, 0.075, 0.05, 'sine', this.sfxBus);
    }

    // ==================== LOBBY PREVIEW ====================
    stopPreview() {
      clearTimeout(this.previewTimer);
      if (this.previewSongId === null) return;
      this.previewSongId = null;
      this.cutMusic(0.06);
      const g = this.musicBus.gain;
      g.cancelScheduledValues(this.ctx.currentTime);
      g.setTargetAtTime(1, this.ctx.currentTime + 0.3, 0.02);
    }

    /** Plays about nine seconds from the song's best-known passage. */
    startPreview(song, onEnd) {
      this.stopPreview();
      const ctx = this.ensureContext();
      if (!ctx || !song) return;
      this.previewSongId = song.id;
      const raw = song.compose();
      const spb = 60 / song.bpm;
      const from = song.previewBeat || 0;
      const length = 9;
      const t0 = ctx.currentTime + 0.12;
      const inRange = (beat) => beat >= from - 0.01 && (beat - from) * spb < length;
      this.setTempo(1 / spb);
      this.setSongLevel(song.level);
      const g = this.musicBus.gain;
      g.cancelScheduledValues(ctx.currentTime);
      g.setValueAtTime(1, ctx.currentTime);
      g.setValueAtTime(1, t0 + length - 1.6);
      g.linearRampToValueAtTime(0, t0 + length);

      const cap = MAX_VOICES;
      const jobs = [];
      raw.events.filter((e) => inRange(e.beat)).forEach((e) => jobs.push([e.beat, (when) => this.playMelody(e.notes, {
        voice: song.voice, preserveScore: song.preserveScore, duration: e.duration * spb, velocity: 0.8, isHold: e.isHold, when
      })]));
      raw.accomp.filter((e) => inRange(e.beat)).forEach((e) => jobs.push([e.beat, (when) => {
        if (e.drum) this.playDrum(e.drum, e.vel, when);
        else this.playAccomp(e.notes, { when, duration: (e.duration || 1) * spb, style: e.style || song.accompStyle, velocity: e.vel });
      }]));
      jobs.sort((a, b) => a[0] - b[0]);

      // Feed the scheduler in short slices so the voice cap is never exceeded by future notes
      let i = 0;
      const pump = () => {
        if (this.previewSongId !== song.id) return;
        const now = ctx.currentTime;
        while (i < jobs.length && this.voices.size < cap - 12) {
          const when = t0 + (jobs[i][0] - from) * spb;
          if (when > now + 0.35) break;
          jobs[i++][1](when);
        }
        if (now >= t0 + length) {
          this.stopPreview();
          if (onEnd) onEnd();
          return;
        }
        this.previewTimer = setTimeout(pump, 90);
      };
      pump();
    }
  }

  window.MT.noteToMidi = noteToMidi;
  window.MT.AudioEngine = AudioEngine;
  window.MT.Audio = new AudioEngine();
})();
