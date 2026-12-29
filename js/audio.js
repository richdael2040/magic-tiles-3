// Pro-grade Web Audio synthesizer: Multi-partial Grand Piano, Rhodes, EDM Pluck,
// Accompaniment Chords/Bass, Electronic Drum Kit, Concert Hall Reverb, and Game SFX
window.MT = window.MT || {};

(function () {
  const NOTE_MAP = {
    C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, Fb: 4,
    'E#': 5, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9,
    'A#': 10, Bb: 10, B: 11, Cb: -1, 'B#': 12
  };

  function noteToMidi(note) {
    if (typeof note === 'number') return note;
    const m = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(String(note).trim());
    if (!m) return 60;
    const name = m[1].toUpperCase() + m[2];
    const oct = parseInt(m[3], 10);
    const semi = NOTE_MAP[name];
    if (semi === undefined) throw new Error(`Unknown note: ${note}`);
    return (oct + 1) * 12 + semi;
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.melodyBus = null;
      this.bgmBus = null;
      this.sfxBus = null;
      this.reverbSend = null;
      this.convolver = null;
      this.noiseBuffer = null;
      this.activeVoices = new Set();
      this.previewTimers = [];
      this.previewSongId = null;
      this.initialized = false;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx({ latencyHint: 'interactive' });
        this._buildGraph();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.applySettings();
      return this.ctx;
    }

    _buildGraph() {
      const ctx = this.ctx;

      // Soft dynamics compressor for lush, zero-clipping piano polyphony
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 18;
      comp.ratio.value = 5;
      comp.attack.value = 0.003;
      comp.release.value = 0.14;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = 0.85;

      this.melodyBus = ctx.createGain();
      this.melodyBus.gain.value = 1.0;

      this.bgmBus = ctx.createGain();
      this.bgmBus.gain.value = 0.65;

      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 0.8;

      // Concert hall algorithmic convolution reverb
      this.convolver = ctx.createConvolver();
      this.convolver.buffer = this._createReverbImpulse(ctx, 1.75, 2.8);

      const reverbFilter = ctx.createBiquadFilter();
      reverbFilter.type = 'lowpass';
      reverbFilter.frequency.value = 3600;

      this.reverbSend = ctx.createGain();
      this.reverbSend.gain.value = 0.28;

      this.melodyBus.connect(comp);
      this.bgmBus.connect(comp);
      this.sfxBus.connect(comp);

      this.melodyBus.connect(this.reverbSend);
      this.bgmBus.connect(this.reverbSend);
      this.reverbSend.connect(this.convolver);
      this.convolver.connect(reverbFilter);
      reverbFilter.connect(comp);

      comp.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);

      // Pre-build short white noise buffer for piano hammer transient & drums
      this.noiseBuffer = this._createNoiseBuffer(ctx, 1.0);
      this.initialized = true;
    }

    _createReverbImpulse(ctx, duration, decay) {
      const rate = ctx.sampleRate;
      const length = Math.floor(rate * duration);
      const impulse = ctx.createBuffer(2, length, rate);
      const preDelaySamples = Math.floor(rate * 0.016);
      for (let ch = 0; ch < 2; ch++) {
        const data = impulse.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < length; i++) {
          if (i < preDelaySamples) {
            data[i] = 0;
            continue;
          }
          const t = (i - preDelaySamples) / (length - preDelaySamples);
          const env = Math.pow(1 - t, decay);
          const white = Math.random() * 2 - 1;
          // Mild one-pole damping so the reverb tail sounds warm and silky
          lp = lp * 0.62 + white * 0.38;
          data[i] = lp * env * 0.55;
        }
      }
      return impulse;
    }

    _createNoiseBuffer(ctx, seconds) {
      const length = Math.floor(ctx.sampleRate * seconds);
      const buf = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buf;
    }

    applySettings() {
      if (!this.ctx || !this.masterGain) return;
      const s = window.MT.Store ? window.MT.Store.getSettings() : { masterVol: 0.85, bgmVol: 0.7, muted: false, reverb: true };
      const now = this.ctx.currentTime;
      const targetMaster = s.muted ? 0 : Math.max(0, Math.min(1, s.masterVol));
      this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.02);
      this.bgmBus.gain.setTargetAtTime(0.25 + s.bgmVol * 0.7, now, 0.02);
      this.reverbSend.gain.setTargetAtTime(s.reverb ? 0.28 : 0.03, now, 0.03);
    }

    getTime() {
      if (!this.ctx) return performance.now() / 1000;
      return this.ctx.currentTime;
    }

    _resolveVoice(songVoice) {
      const pref = window.MT.Store ? window.MT.Store.getSettings().instrument : 'auto';
      if (pref && pref !== 'auto') return pref;
      return songVoice || 'grand';
    }

    /**
     * Play one or more melody notes (chord) triggered by player tile tap/hold.
     * Returns a voice controller with `.release()` for early hold release damping.
     */
    playMelody(notes, opts = {}) {
      const ctx = this.ensureContext();
      if (!ctx) return { release() {} };
      const list = Array.isArray(notes) ? notes : [notes];
      const voice = this._resolveVoice(opts.voice);
      const velocity = opts.velocity ?? 0.9;
      const duration = Math.max(0.18, opts.duration ?? 0.65);
      const isHold = !!opts.isHold;
      const when = opts.when ?? ctx.currentTime;
      const bus = opts.isBgm ? this.bgmBus : this.melodyBus;

      const handles = [];
      const chordScale = list.length > 1 ? 1 / Math.pow(list.length, 0.38) : 1;

      for (const n of list) {
        if (n == null) continue;
        const midi = noteToMidi(n);
        let h;
        if (voice === 'rhodes') {
          h = this._triggerRhodes(ctx, midi, velocity * chordScale, duration, isHold, when, bus);
        } else if (voice === 'edm') {
          h = this._triggerEdmPluck(ctx, midi, velocity * chordScale, duration, isHold, when, bus);
        } else if (voice === 'celesta') {
          h = this._triggerCelesta(ctx, midi, velocity * chordScale, duration, when, bus);
        } else {
          h = this._triggerGrandPiano(ctx, midi, velocity * chordScale, duration, isHold, when, bus);
        }
        if (h) handles.push(h);
      }

      return {
        release: () => {
          for (const h of handles) h.release();
        }
      };
    }

    _triggerGrandPiano(ctx, midi, velocity, duration, isHold, when, dest) {
      const freq = midiToFreq(midi);
      // Lower piano keys ring longer than upper keys
      const naturalDecay = Math.max(0.55, Math.min(2.6, 2.2 - (midi - 48) * 0.032));
      const sustainDur = isHold ? Math.max(duration + 0.35, 1.2) : Math.max(duration, naturalDecay);
      const stopAt = when + sustainDur + 0.15;

      const envGain = ctx.createGain();
      const peak = Math.min(0.42, 0.28 * velocity);
      envGain.gain.setValueAtTime(0.0001, when);
      envGain.gain.linearRampToValueAtTime(peak, when + 0.006);
      if (isHold) {
        envGain.gain.exponentialRampToValueAtTime(peak * 0.56, when + 0.18);
        envGain.gain.exponentialRampToValueAtTime(peak * 0.22, when + sustainDur);
        envGain.gain.exponentialRampToValueAtTime(0.0001, stopAt);
      } else {
        envGain.gain.exponentialRampToValueAtTime(peak * 0.44, when + 0.14);
        envGain.gain.exponentialRampToValueAtTime(0.0001, when + sustainDur);
      }

      // Dynamic hammer-brightness lowpass filter
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      const brightStart = Math.min(11000, freq * (6.2 + velocity * 3.0));
      const warmEnd = Math.min(4200, Math.max(680, freq * 2.1));
      filter.frequency.setValueAtTime(brightStart, when);
      filter.frequency.exponentialRampToValueAtTime(warmEnd, when + 0.28);
      filter.Q.value = 0.8;

      // Subtle stereo piano-keyboard imaging (low=left, high=right)
      let outNode = filter;
      if (ctx.createStereoPanner) {
        const pan = ctx.createStereoPanner();
        pan.pan.value = Math.max(-0.38, Math.min(0.38, (midi - 64) / 48));
        filter.connect(pan);
        pan.connect(envGain);
      } else {
        filter.connect(envGain);
      }
      envGain.connect(dest);

      // Layered partials approximating real piano string spectrum + unison detune
      const osc1 = ctx.createOscillator();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, when);

      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2.0012, when); // tiny piano string inharmonicity
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.42, when);
      g2.gain.exponentialRampToValueAtTime(0.08, when + Math.min(0.7, sustainDur));

      const osc3 = ctx.createOscillator();
      osc3.type = 'sawtooth';
      osc3.frequency.setValueAtTime(freq, when);
      osc3.detune.setValueAtTime(2.6, when);
      const g3 = ctx.createGain();
      g3.gain.setValueAtTime(0.14, when);
      g3.gain.exponentialRampToValueAtTime(0.015, when + 0.24);

      osc1.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      osc3.connect(g3);
      g3.connect(filter);

      // Subtle wooden felt hammer thump transient
      let hammerSrc = null;
      if (this.noiseBuffer && velocity > 0.35) {
        hammerSrc = ctx.createBufferSource();
        hammerSrc.buffer = this.noiseBuffer;
        const hFilter = ctx.createBiquadFilter();
        hFilter.type = 'bandpass';
        hFilter.frequency.value = Math.min(3400, Math.max(700, freq * 2.2));
        hFilter.Q.value = 1.4;
        const hGain = ctx.createGain();
        hGain.gain.setValueAtTime(0.055 * velocity, when);
        hGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.016);
        hammerSrc.connect(hFilter);
        hFilter.connect(hGain);
        hGain.connect(envGain);
        hammerSrc.start(when);
        hammerSrc.stop(when + 0.022);
      }

      osc1.start(when);
      osc2.start(when);
      osc3.start(when);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      osc3.stop(stopAt);

      const record = { oscs: [osc1, osc2, osc3], envGain };
      this.activeVoices.add(record);
      osc1.onended = () => {
        this.activeVoices.delete(record);
      };

      return {
        release: () => {
          const t = ctx.currentTime;
          try {
            envGain.gain.cancelScheduledValues(t);
            envGain.gain.setValueAtTime(Math.max(0.0001, envGain.gain.value), t);
            envGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
            osc1.stop(t + 0.18);
            osc2.stop(t + 0.18);
            osc3.stop(t + 0.18);
          } catch (e) {}
        }
      };
    }

    _triggerRhodes(ctx, midi, velocity, duration, isHold, when, dest) {
      const freq = midiToFreq(midi);
      const dur = isHold ? Math.max(duration + 0.4, 1.3) : Math.max(duration, 1.15);
      const stopAt = when + dur + 0.15;

      const envGain = ctx.createGain();
      const peak = Math.min(0.36, 0.24 * velocity);
      envGain.gain.setValueAtTime(0.0001, when);
      envGain.gain.linearRampToValueAtTime(peak, when + 0.007);
      envGain.gain.exponentialRampToValueAtTime(peak * 0.48, when + 0.25);
      envGain.gain.exponentialRampToValueAtTime(0.0001, stopAt);

      // FM tine bell
      const carrier = ctx.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(freq, when);

      const mod = ctx.createOscillator();
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 4, when);
      const modGain = ctx.createGain();
      modGain.gain.setValueAtTime(freq * 0.9 * velocity, when);
      modGain.gain.exponentialRampToValueAtTime(0.01, when + 0.18);
      mod.connect(modGain);
      modGain.connect(carrier.frequency);

      const sub = ctx.createOscillator();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(freq, when);
      sub.detune.setValueAtTime(3.2, when);
      const subG = ctx.createGain();
      subG.gain.value = 0.28;

      carrier.connect(envGain);
      sub.connect(subG);
      subG.connect(envGain);
      envGain.connect(dest);

      carrier.start(when);
      mod.start(when);
      sub.start(when);
      carrier.stop(stopAt);
      mod.stop(stopAt);
      sub.stop(stopAt);

      return {
        release: () => {
          const t = ctx.currentTime;
          try {
            envGain.gain.cancelScheduledValues(t);
            envGain.gain.setValueAtTime(Math.max(0.0001, envGain.gain.value), t);
            envGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
            carrier.stop(t + 0.18);
            mod.stop(t + 0.18);
            sub.stop(t + 0.18);
          } catch (e) {}
        }
      };
    }

    _triggerEdmPluck(ctx, midi, velocity, duration, isHold, when, dest) {
      const freq = midiToFreq(midi);
      const dur = isHold ? Math.max(duration + 0.25, 0.9) : Math.max(duration, 0.65);
      const stopAt = when + dur + 0.12;

      const envGain = ctx.createGain();
      const peak = Math.min(0.34, 0.24 * velocity);
      envGain.gain.setValueAtTime(0.0001, when);
      envGain.gain.linearRampToValueAtTime(peak, when + 0.005);
      envGain.gain.exponentialRampToValueAtTime(peak * (isHold ? 0.58 : 0.34), when + 0.16);
      envGain.gain.exponentialRampToValueAtTime(0.0001, stopAt);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 2.4;
      filter.frequency.setValueAtTime(Math.min(9500, freq * 10), when);
      filter.frequency.exponentialRampToValueAtTime(Math.max(700, freq * 2.4), when + 0.18);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, when);
      osc1.detune.setValueAtTime(-7, when);

      const osc2 = ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(freq, when);
      osc2.detune.setValueAtTime(7, when);

      const osc3 = ctx.createOscillator();
      osc3.type = 'triangle';
      osc3.frequency.setValueAtTime(freq * 2, when);
      const g3 = ctx.createGain();
      g3.gain.value = 0.22;

      osc1.connect(filter);
      osc2.connect(filter);
      osc3.connect(g3);
      g3.connect(filter);
      filter.connect(envGain);
      envGain.connect(dest);

      osc1.start(when);
      osc2.start(when);
      osc3.start(when);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      osc3.stop(stopAt);

      return {
        release: () => {
          const t = ctx.currentTime;
          try {
            envGain.gain.cancelScheduledValues(t);
            envGain.gain.setValueAtTime(Math.max(0.0001, envGain.gain.value), t);
            envGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
            osc1.stop(t + 0.14);
            osc2.stop(t + 0.14);
            osc3.stop(t + 0.14);
          } catch (e) {}
        }
      };
    }

    _triggerCelesta(ctx, midi, velocity, duration, when, dest) {
      const freq = midiToFreq(midi);
      const stopAt = when + Math.max(duration, 1.3);
      const envGain = ctx.createGain();
      const peak = Math.min(0.32, 0.22 * velocity);
      envGain.gain.setValueAtTime(0.0001, when);
      envGain.gain.linearRampToValueAtTime(peak, when + 0.004);
      envGain.gain.exponentialRampToValueAtTime(0.0001, stopAt);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, when);

      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 3.0, when);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.24, when);
      g2.gain.exponentialRampToValueAtTime(0.001, when + 0.22);

      osc1.connect(envGain);
      osc2.connect(g2);
      g2.connect(envGain);
      envGain.connect(dest);

      osc1.start(when);
      osc2.start(when);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      return { release() {} };
    }

    /**
     * Play warm backing piano harmony / bass / synth pad scheduled cleanly on AudioContext time
     */
    playAccomp(notes, opts = {}) {
      const ctx = this.ensureContext();
      if (!ctx || !notes || !notes.length) return;
      const when = opts.when ?? ctx.currentTime;
      const duration = opts.duration ?? 0.8;
      const style = opts.style || 'piano';
      const velocity = opts.velocity ?? 0.44;

      if (style === 'pad' || style === 'edm') {
        for (const n of notes) {
          const midi = noteToMidi(n);
          const freq = midiToFreq(midi);
          const env = ctx.createGain();
          const peak = (0.11 * velocity) / Math.sqrt(notes.length);
          env.gain.setValueAtTime(0.0001, when);
          env.gain.linearRampToValueAtTime(peak, when + 0.05);
          env.gain.exponentialRampToValueAtTime(0.0001, when + duration + 0.18);

          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = midi < 50 ? 420 : 1450;

          const osc = ctx.createOscillator();
          osc.type = midi < 50 ? 'triangle' : 'sawtooth';
          osc.frequency.setValueAtTime(freq, when);
          osc.connect(filter);
          filter.connect(env);
          env.connect(this.bgmBus);
          osc.start(when);
          osc.stop(when + duration + 0.22);
        }
      } else {
        // Soft acoustic left-hand piano accompaniment
        const chordScale = 1 / Math.pow(notes.length, 0.42);
        for (const n of notes) {
          const midi = noteToMidi(n);
          this._triggerGrandPiano(ctx, midi, velocity * chordScale, duration, false, when, this.bgmBus);
        }
      }
    }

    /**
     * Electronic drum kit for EDM & Pop songs
     */
    playDrum(type, velocity = 0.75, when) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = when ?? ctx.currentTime;

      if (type === 'kick') {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(145, t);
        osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
        g.gain.setValueAtTime(0.45 * velocity, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
        osc.connect(g);
        g.connect(this.bgmBus);
        osc.start(t);
        osc.stop(t + 0.26);
      } else if (type === 'snare' || type === 'clap') {
        if (this.noiseBuffer) {
          const src = ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const hp = ctx.createBiquadFilter();
          hp.type = 'bandpass';
          hp.frequency.value = type === 'clap' ? 1850 : 2400;
          hp.Q.value = 0.9;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.24 * velocity, t);
          g.gain.exponentialRampToValueAtTime(0.0001, t + (type === 'clap' ? 0.14 : 0.16));
          src.connect(hp);
          hp.connect(g);
          g.connect(this.bgmBus);
          src.start(t);
          src.stop(t + 0.18);
        }
        const body = ctx.createOscillator();
        const bg = ctx.createGain();
        body.type = 'triangle';
        body.frequency.setValueAtTime(190, t);
        body.frequency.exponentialRampToValueAtTime(95, t + 0.08);
        bg.gain.setValueAtTime(0.18 * velocity, t);
        bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
        body.connect(bg);
        bg.connect(this.bgmBus);
        body.start(t);
        body.stop(t + 0.12);
      } else if (type === 'hat' || type === 'ohat') {
        if (!this.noiseBuffer) return;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 7200;
        const g = ctx.createGain();
        const dur = type === 'ohat' ? 0.18 : 0.045;
        g.gain.setValueAtTime(0.11 * velocity, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(hp);
        hp.connect(g);
        g.connect(this.bgmBus);
        src.start(t);
        src.stop(t + dur + 0.01);
      }
    }

    // ==================== GAME SFX ====================
    playFail() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = ctx.currentTime;
      // Classic Magic Tiles dissonant minor-second crash
      const dissonant = [45, 46, 51, 52];
      for (const m of dissonant) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(midiToFreq(m), t);
        osc.frequency.exponentialRampToValueAtTime(midiToFreq(m - 2), t + 0.35);

        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 720;

        g.gain.setValueAtTime(0.14, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);

        osc.connect(f);
        f.connect(g);
        g.connect(this.sfxBus);
        osc.start(t);
        osc.stop(t + 0.4);
      }
    }

    playStar() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = ctx.currentTime;
      const notes = [72, 76, 79, 84];
      notes.forEach((m, i) => {
        this._triggerCelesta(ctx, m, 0.72, 0.45, t + i * 0.055, this.sfxBus);
      });
    }

    playCrown() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = ctx.currentTime;
      const notes = [74, 78, 81, 86, 90];
      notes.forEach((m, i) => {
        this._triggerCelesta(ctx, m, 0.8, 0.55, t + i * 0.05, this.sfxBus);
      });
    }

    playTick(isGo = false) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isGo ? 1046.5 : 660, t);
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (isGo ? 0.22 : 0.09));
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.25);
    }

    playUiClick() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(880, t);
      osc.frequency.exponentialRampToValueAtTime(520, t + 0.04);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.05);
    }

    // ==================== SONG LOBBY PREVIEW ====================
    stopPreview() {
      for (const id of this.previewTimers) clearTimeout(id);
      this.previewTimers = [];
      this.previewSongId = null;
    }

    startPreview(song, onEnd) {
      this.stopPreview();
      const ctx = this.ensureContext();
      if (!ctx || !song) return;
      this.previewSongId = song.id;

      const built = window.MT.buildSongChart(song, 0);
      const secPerBeat = 60 / song.bpm;
      const maxPreviewSec = 5.4;

      // Schedule first ~5 seconds of melody + accompaniment
      for (const tile of built.tiles) {
        const delaySec = tile.beat * secPerBeat;
        if (delaySec > maxPreviewSec) break;
        const id = setTimeout(() => {
          if (this.previewSongId !== song.id) return;
          this.playMelody(tile.notes, {
            voice: song.voice,
            duration: Math.max(0.28, tile.duration * secPerBeat),
            velocity: 0.62
          });
        }, delaySec * 1000);
        this.previewTimers.push(id);
      }

      for (const ev of built.accomp) {
        const delaySec = ev.beat * secPerBeat;
        if (delaySec > maxPreviewSec) break;
        const id = setTimeout(() => {
          if (this.previewSongId !== song.id) return;
          if (ev.drum) {
            this.playDrum(ev.drum, (ev.vel ?? 0.6) * 0.7);
          } else if (ev.notes) {
            this.playAccomp(ev.notes, {
              duration: (ev.duration || 1) * secPerBeat,
              style: ev.style || song.accompStyle,
              velocity: (ev.vel ?? 0.4) * 0.75
            });
          }
        }, delaySec * 1000);
        this.previewTimers.push(id);
      }

      const endId = setTimeout(() => {
        if (this.previewSongId === song.id) {
          this.previewSongId = null;
          if (onEnd) onEnd();
        }
      }, (maxPreviewSec + 0.6) * 1000);
      this.previewTimers.push(endId);
    }
  }

  window.MT.noteToMidi = noteToMidi;
  window.MT.Audio = new AudioEngine();
})();
