// Core Magic Tiles 3 Gameplay Engine:
// - Wait-for-START tile mechanic
// - Real-time scrolling with a look-ahead backing track scheduler on the audio clock
// - Multi-touch + Mouse + 4-key Keyboard input
// - Tap / hold / double tiles; a mistake shows MISS and the song always goes on
// - Seamless 3-Star -> 3-Crown Endless Speed-Up loop
// - A left hand that follows the player's own timing
window.MT = window.MT || {};

(function () {
  class GameEngine {
    constructor(canvas, callbacks) {
      this.canvas = canvas;
      this.renderer = new window.MT.StageRenderer(canvas);
      this.cb = callbacks || {};

      this.song = null;
      this.phase = 'idle'; // idle | waiting_start | playing | paused | countdown | results
      this.rafId = null;
      this.lastFrameTs = 0;
      this.visualTime = 0;

      // Timing & music progression
      this.currentBeat = 0;
      this.loopIndex = 0;
      this.loopTotalBeats = 64;
      this.rowBeats = 0.5;
      this.nextLoopStartBeat = 64;
      this.baseSpeedMult = 1.0;
      this.loopSpeedMult = 1.0;
      this.peakSpeed = 1.0;
      this.tempoFollow = 1; // above 1 while the player keeps running ahead of the song

      // Active chart entities
      this.tiles = [];
      this.accomp = [];
      this.accompCursor = 0;

      // Score & progression stats
      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.perfect = 0;
      this.great = 0;
      this.cool = 0;
      this.missedCount = 0;
      this.starsEarned = 0;
      this.crownsEarned = 0;

      // Lane input state
      this.lanePressGlow = [0, 0, 0, 0];
      this.laneDownCount = [0, 0, 0, 0];
      this.laneLastHitTime = [-10, -10, -10, -10];
      this.activeHoldByLane = [null, null, null, null];
      this.pointerLaneMap = new Map();
      this.keyDownSet = new Set();

      // Feedback & fail state
      this.lastJudgment = '';
      this.judgmentAge = 99;
      this.errorTile = null;
      this.countdownLeft = 0;
      this.countdownText = '';
      this.countdownLastInt = 0;

      // Key labels only make sense where there is a mouse and keyboard
      this.hasKeyboard = !window.matchMedia || window.matchMedia('(any-hover: hover)').matches;

      this._bindCanvasInput();
    }

    getEffectiveSpeed() {
      return this.baseSpeedMult * this.loopSpeedMult;
    }

    get isCrownStage() {
      return this.starsEarned >= 3 && !this.song.singlePass;
    }

    getBps() {
      if (!this.song) return 2;
      return (this.song.bpm / 60) * this.getEffectiveSpeed() * this.tempoFollow;
    }

    getLayout() {
      const W = this.renderer.width;
      const H = this.renderer.height;
      const laneW = W / 4;
      const judgeY = H * 0.785;
      // Songs built on sixteenths scroll further per beat so every note gets its own row
      const dense = this.rowBeats <= 0.25;
      const tapTileH = Math.round(Math.min(H * (dense ? 0.15 : 0.165), laneW * 1.35));
      const pxPerBeat = H * (dense ? 0.44 : 0.285);
      return { W, H, laneW, judgeY, tapTileH, pxPerBeat };
    }

    startSong(song, options = {}) {
      window.MT.Audio.stopPreview();
      window.MT.Audio.ensureContext();

      this.song = song;
      this.renderer.resize();
      this.renderer.resetVfx();

      const settings = window.MT.Store.getSettings();
      const diffId = options.difficultyMode || settings.difficultyMode || 'normal';
      this.diffMode = window.MT.getDifficultyMode(diffId);
      const userBaseSpeed = options.speedMult || settings.baseSpeed || 1.0;
      this.baseSpeedMult = userBaseSpeed * this.diffMode.speedMult;
      this.loopSpeedMult = 1.0;
      this.peakSpeed = this.getEffectiveSpeed();

      this.loopIndex = 0;
      this.builtLoopCount = 1;
      this.currentBeat = 0;
      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.perfect = 0;
      this.great = 0;
      this.cool = 0;
      this.missedCount = 0;
      this.starsEarned = 0;
      this.crownsEarned = 0;
      this.starMarks = [false, false, false];
      this.crownMarks = [false, false, false];
      this.stageStartBeat = 0; // where the current star or crown lap began
      this.checkpoint = 0;
      this.sectionHits = 0;
      this.sectionSlips = 0;

      this.lanePressGlow = [0, 0, 0, 0];
      this.laneDownCount = [0, 0, 0, 0];
      this.laneLastHitTime = [-10, -10, -10, -10];
      this.activeHoldByLane = [null, null, null, null];
      this.pointerLaneMap.clear();
      this.keyDownSet.clear();
      this.lastJudgment = '';
      this.judgmentAge = 99;
      this.errorTile = null;

      // Build Loop 0 chart with selected difficulty mode
      const built = window.MT.buildSongChart(song, 0, 0, this.diffMode.id);
      this.tiles = built.tiles;
      this.accomp = built.accomp;
      this.accompCursor = 0;
      this.backTile = -1;      // beat of the tile the left hand is currently under
      this.backShift = 0;      // how early (-) or late (+) that tile sounded, in seconds
      this.backTapped = true;  // false once a tile went by without the player
      this.tapBeat = -1;       // the tile tapped last, and how early (-) or late (+) that was
      this.tapShift = 0;
      this.pace = 1;           // the player's own time per beat, 1 = exactly the song's
      this.late = 0;           // how far behind the line this player usually taps, in seconds
      this.sway = 0.05;        // how much one tap differs from what the last ones promised, in seconds
      this.ahead = 0;          // how far in front of the line the last taps were, in seconds
      this.tempoFollow = 1;
      this.followsTaps = built.followsTaps;
      this.loopTotalBeats = built.totalBeats;
      this.rowBeats = built.rowBeats;
      this.nextLoopStartBeat = built.totalBeats + 2.0;
      window.MT.Audio.setTempo(this.getBps());
      window.MT.Audio.setSongLevel(song.level);
      this.renderer.setTheme(this._getActiveTheme());

      // Mark the very first tile as the iconic glowing START tile!
      if (this.tiles.length > 0) {
        const firstBeat = this.tiles[0].beat;
        this.currentBeat = firstBeat;
        this.tiles[0].isStartTile = true;
      }

      this.phase = 'waiting_start';
      this._emitHud(true);

      this.lastFrameTs = performance.now();
      if (this.rafId) cancelAnimationFrame(this.rafId);
      const tick = (ts) => {
        this._frame(ts);
        if (this.phase !== 'idle') {
          this.rafId = requestAnimationFrame(tick);
        }
      };
      this.rafId = requestAnimationFrame(tick);
    }

    stop() {
      this.phase = 'idle';
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this._releaseAllHolds();
      window.MT.Audio.cutMusic(0.15);
    }

    pause() {
      if (this.phase !== 'playing' && this.phase !== 'countdown') return;
      this._releaseAllHolds();
      window.MT.Audio.cutMusic(0.12);
      this.phase = 'paused';
      if (this.cb.onPause) this.cb.onPause();
    }

    resumeWithCountdown() {
      if (this.phase !== 'paused') return;
      this.phase = 'countdown';
      this.countdownLeft = 2.4;
      this.countdownLastInt = 4;
      this.countdownText = '3';
      this.lastFrameTs = performance.now();
    }

    finishToResults() {
      this._releaseAllHolds();
      this.phase = 'results';
      const totalHits = this.perfect + this.great + this.cool;
      const totalJudged = totalHits + this.missedCount;
      const weighted = this.perfect * 1.0 + this.great * 0.8 + this.cool * 0.55;
      const accuracy = totalJudged > 0 ? Math.round((weighted / totalJudged) * 100) : 0;

      const summary = {
        song: this.song,
        score: this.score,
        stars: this.starsEarned,
        crowns: this.crownsEarned,
        perfect: this.perfect,
        great: this.great,
        cool: this.cool,
        maxCombo: this.maxCombo,
        accuracy,
        peakSpeed: this.peakSpeed,
        missed: this.missedCount
      };
      if (this.cb.onResults) this.cb.onResults(summary);
    }

    // ==================== INPUT HANDLING (POINTER + KEYBOARD) ====================
    _bindCanvasInput() {
      const getLaneAndY = (ev) => {
        const rect = this.canvas.getBoundingClientRect();
        const x = ev.clientX - rect.left;
        const y = ev.clientY - rect.top;
        const lane = Math.max(0, Math.min(3, Math.floor((x / rect.width) * 4)));
        return { lane, y };
      };

      this.canvas.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        try {
          this.canvas.setPointerCapture(ev.pointerId);
        } catch (e) {}
        const { lane, y } = getLaneAndY(ev);
        this.pointerLaneMap.set(ev.pointerId, lane);
        this.pressLane(lane, y, ev.timeStamp);
      });

      const endPointer = (ev) => {
        if (!this.pointerLaneMap.has(ev.pointerId)) return;
        const lane = this.pointerLaneMap.get(ev.pointerId);
        this.pointerLaneMap.delete(ev.pointerId);
        this.releaseLane(lane);
      };

      // On phones a long press would otherwise open the text menu and cancel the touch in mid-note
      const stage = this.canvas.closest('.view-game') || this.canvas;
      const block = (ev) => {
        if (!ev.target.closest('button, .game-overlay')) ev.preventDefault();
      };
      ['touchstart', 'touchmove', 'contextmenu'].forEach((type) => {
        stage.addEventListener(type, block, { passive: false });
      });

      this.canvas.addEventListener('pointerup', endPointer);
      this.canvas.addEventListener('pointercancel', endPointer);
    }

    handleKeyDown(ev) {
      if (this.phase === 'idle' || this.phase === 'results') return false;
      if (ev.code === 'Escape') {
        if (this.phase === 'playing' || this.phase === 'countdown') {
          this.pause();
          return true;
        }
        return false;
      }
      if (this.phase !== 'waiting_start' && this.phase !== 'playing') return false;
      if (ev.repeat || this.keyDownSet.has(ev.code)) return true;

      const keys = window.MT.Store.getSettings().keys;
      const lane = keys.indexOf(ev.code);
      if (lane === -1) return false;

      this.keyDownSet.add(ev.code);
      this.pressLane(lane, null, ev.timeStamp);
      return true;
    }

    handleKeyUp(ev) {
      if (!this.keyDownSet.has(ev.code)) return;
      this.keyDownSet.delete(ev.code);
      const keys = window.MT.Store.getSettings().keys;
      const lane = keys.indexOf(ev.code);
      if (lane !== -1) this.releaseLane(lane);
    }

    /** Beat at a moment between frames, so judging uses the real press time, not the last frame. */
    _beatAt(ms) {
      const ahead = Math.max(-0.05, Math.min(0.1, (ms - this.lastFrameTs) / 1000));
      return this.currentBeat + ahead * this.getBps();
    }

    pressLane(lane, pointerY, stampMs = performance.now()) {
      if (this.phase !== 'waiting_start' && this.phase !== 'playing') return;
      window.MT.Audio.ensureContext();

      this.laneDownCount[lane] = (this.laneDownCount[lane] || 0) + 1;
      this.lanePressGlow[lane] = 1.0;

      const layout = this.getLayout();
      const settings = window.MT.Store.getSettings();
      const offsetBeats = ((settings.offsetMs || 0) / 1000) * this.getBps();
      const nowBeat = this.phase === 'playing' ? this._beatAt(stampMs) : this.currentBeat;
      const evalBeat = nowBeat + offsetBeats;

      // WAITING FOR START TILE
      if (this.phase === 'waiting_start') {
        const startTile = this.tiles[0];
        if (!startTile) return;
        // Allow tapping the START lane (or tapping directly on it)
        if (lane === startTile.lane) {
          this.phase = 'playing';
          this.laneLastHitTime[lane] = this.visualTime;
          this.lastFrameTs = performance.now();
          this._hitTile(startTile, 'PERFECT', layout.judgeY - layout.tapTileH / 2);
        }
        return;
      }

      // PLAYING: Find earliest hittable pending tile in this lane
      let candidate = null;
      let candidateBottomY = 0;
      let candidateTopY = 0;

      for (const tile of this.tiles) {
        if (tile.state !== 'pending' || tile.lane !== lane) continue;
        const h = this._getTileHeight(tile, layout);
        const bottomY = layout.judgeY - (tile.beat - nowBeat) * layout.pxPerBeat;
        const topY = bottomY - h;

        // If user clicked directly with mouse/touch, check generous tile bounds first
        if (pointerY !== null) {
          if (pointerY >= topY - 42 && pointerY <= bottomY + 56 && bottomY >= 40) {
            candidate = tile;
            candidateBottomY = bottomY;
            candidateTopY = topY;
            break;
          }
        }

        // Standard Magic Tiles playable zone: tile is comfortably visible on screen!
        if (bottomY >= layout.H * 0.1 && topY <= layout.H + 54) {
          candidate = tile;
          candidateBottomY = bottomY;
          candidateTopY = topY;
          break;
        }

        // Tiles are sorted by beat; if this one is still above screen, stop searching
        if (bottomY < layout.H * 0.04) break;
      }

      if (!candidate) {
        // Forgiving anti-bounce & active-hold guard (prevents unfair phantom deaths!)
        if (this.activeHoldByLane[lane] || this.visualTime - this.laneLastHitTime[lane] < 0.14) {
          return;
        }
        // MIS-TAP on empty lane!
        const tapY = pointerY !== null ? pointerY : layout.judgeY - layout.tapTileH * 0.35;
        this._slipWrongTap(lane, tapY);
        return;
      }

      // Evaluate timing accuracy relative to sweet-spot Judgment Line
      const bps = this.getBps();
      const beatDiff = Math.abs(candidate.beat - evalBeat);
      const msDiff = (beatDiff / bps) * 1000;
      const pxDiff = Math.abs(candidateBottomY - layout.judgeY);

      let judgment = 'COOL';
      const dm = this.diffMode || window.MT.getDifficultyMode('normal');
      if (msDiff <= dm.perfectMs || pxDiff <= dm.perfectPx) {
        judgment = 'PERFECT';
      } else if (msDiff <= dm.greatMs || pxDiff <= dm.greatPx) {
        judgment = 'GREAT';
      }

      this.laneLastHitTime[lane] = this.visualTime;
      const hitY = candidate.isHold
        ? Math.min(layout.judgeY, candidateBottomY - 20)
        : Math.max(40, Math.min(layout.H - 24, (candidateTopY + candidateBottomY) / 2));
      this._hitTile(candidate, judgment, hitY);
    }

    releaseLane(lane) {
      this.laneDownCount[lane] = Math.max(0, (this.laneDownCount[lane] || 0) - 1);
      if (this.laneDownCount[lane] > 0) return;

      const held = this.activeHoldByLane[lane];
      if (held && held.state === 'holding') {
        held.state = 'hit';
        held.hitVisualTime = this.visualTime;
        if (held.voiceHandle) {
          held.voiceHandle.release(); // a piano note rings on, only a synth stops here
          held.voiceHandle = null;
        }
        this.activeHoldByLane[lane] = null;
      }
    }

    _releaseAllHolds() {
      for (let l = 0; l < 4; l++) {
        this.laneDownCount[l] = 0;
        const held = this.activeHoldByLane[l];
        if (held) {
          if (held.voiceHandle) {
            held.voiceHandle.release();
            held.voiceHandle = null;
          }
          if (held.state === 'holding') {
            held.state = 'hit';
            held.hitVisualTime = this.visualTime;
          }
          this.activeHoldByLane[l] = null;
        }
      }
    }

    _hitTile(tile, judgment, hitY) {
      const bps = this.getBps();
      const durSec = tile.duration / bps;
      const vel = judgment === 'PERFECT' ? 0.96 : judgment === 'GREAT' ? 0.84 : 0.72;

      // Play tile melody note(s) immediately with zero latency!
      const voiceHandle = window.MT.Audio.playMelody(tile.notes, {
        voice: this.song.voice,
        preserveScore: this.song.preserveScore,
        duration: this.song.preserveScore ? durSec : Math.max(0.28, durSec),
        velocity: vel,
        isHold: tile.isHold
      });
      // Use the same pace estimate for the notes inside a tap and the backing.
      const tapBeat = this._beatAt(performance.now());
      this._learnTiming(tile, (tapBeat - tile.beat) / bps);
      for (const f of tile.follow) {
        window.MT.Audio.playMelody(f.notes, {
          voice: this.song.voice,
          preserveScore: this.song.preserveScore,
          duration: this.song.preserveScore ? f.duration / bps : Math.max(0.2, f.duration / bps),
          velocity: vel * 0.8,
          when: window.MT.Audio.getTime() + (f.dt * this.pace) / bps
        });
      }

      this._scheduleAccomp(tapBeat);

      // Scoring (authentic Magic Tiles 3 combo scaling!)
      this.sectionHits += 1;
      this.combo += 1;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;

      let basePts = 1;
      if (judgment === 'PERFECT') {
        this.perfect += 1;
        basePts = this.loopIndex >= 1 ? 5 : this.combo >= 25 ? 4 : 3;
      } else if (judgment === 'GREAT') {
        this.great += 1;
        basePts = 2;
      } else {
        this.cool += 1;
        basePts = 1;
      }
      this.score += basePts;
      this.lastJudgment = judgment;
      this.judgmentAge = 0;

      const theme = this._getActiveTheme();
      this.renderer.spawnHitBurst(tile.lane, hitY, judgment, theme.accent);
      this.renderer.comboPop = 1;

      if (tile.isHold) {
        tile.state = 'holding';
        tile.holdProgress = 0.08;
        tile.voiceHandle = voiceHandle;
        this.activeHoldByLane[tile.lane] = tile;
      } else {
        tile.state = 'hit';
        tile.hitVisualTime = this.visualTime;
      }

      this._emitHud(false, true);
    }

    /** A mistake that does not stop the song: the combo breaks and MISS is shown. */
    _slip() {
      this.missedCount += 1;
      this.sectionSlips += 1;
      this.combo = 0;
      this.lastJudgment = 'MISS';
      this.judgmentAge = 0;
    }

    _slipWrongTap(lane, y) {
      this._slip();
      // Mashing must not pile up into noise
      if (!this.errorTile) {
        window.MT.Audio.playMiss();
        this.renderer.shake = 0.5;
        if (navigator.vibrate) navigator.vibrate(25);
      }
      this.errorTile = { lane, y, elapsed: 0 };
    }

    // ==================== MAIN ANIMATION LOOP ====================
    _frame(ts) {
      const rawDt = (ts - this.lastFrameTs) / 1000;
      this.lastFrameTs = ts;
      // Music time follows the real clock even when a frame is dropped; only effects are clamped
      const songDt = Math.min(0.25, Math.max(0, rawDt));
      const dt = Math.min(0.05, songDt);
      this.visualTime += dt;
      this.judgmentAge += dt;

      // Decay lane press glow smoothly
      for (let l = 0; l < 4; l++) {
        if (this.laneDownCount[l] > 0) {
          this.lanePressGlow[l] = Math.min(1, this.lanePressGlow[l] + dt * 12);
        } else {
          this.lanePressGlow[l] = Math.max(0, this.lanePressGlow[l] - dt * 6.5);
        }
      }

      if (this.phase === 'countdown') {
        this._updateCountdown(dt);
      } else if (this.phase === 'playing') {
        this._updatePlaying(songDt);
      }

      this.renderer.updateVfx(dt, this.isCrownStage);
      this._renderStage();
    }

    _updateCountdown(dt) {
      this.countdownLeft -= dt;
      const n = Math.ceil(this.countdownLeft / 0.72);
      if (n !== this.countdownLastInt && n >= 1 && n <= 3) {
        this.countdownLastInt = n;
        this.countdownText = String(n);
        window.MT.Audio.playTick(false);
      }
      if (this.countdownLeft <= 0) {
        window.MT.Audio.playTick(true);
        this.countdownText = '';
        this.phase = 'playing';
      }
    }

    _updatePlaying(dt) {
      this._followTempo(dt);
      const bps = this.getBps();
      this.currentBeat += bps * dt;

      if (this.errorTile && (this.errorTile.elapsed += dt) > 0.34) this.errorTile = null;

      const layout = this.getLayout();

      // 1. Schedule backing piano harmonies & EDM drums tightly on beat
      this._scheduleAccomp();

      // 2. Update active Hold tiles (continuous rising neon fill + sparkle + bonus ticks!)
      for (let l = 0; l < 4; l++) {
        const held = this.activeHoldByLane[l];
        if (!held || held.state !== 'holding') continue;

        const prog = (this.currentBeat - held.beat) / Math.max(0.25, held.visualDur);
        held.holdProgress = Math.max(0.08, Math.min(1, prog));

        // Emit rising sparkles at the rising contact edge
        const h = this._getTileHeight(held, layout);
        const bottomY = layout.judgeY - (held.beat - this.currentBeat) * layout.pxPerBeat;
        const tipY = Math.max(40, Math.min(layout.H - 20, bottomY - h * held.holdProgress));
        if (Math.random() < dt * 28) {
          this.renderer.spawnHoldSparkle(l, tipY, this._getActiveTheme().accent);
        }

        // Award +1 hold tick every 0.45 beats sustained
        const ticksExpected = Math.floor(held.holdProgress * Math.max(2, Math.round(held.visualDur * 2)));
        if (ticksExpected > held.holdTicksAwarded) {
          const gained = ticksExpected - held.holdTicksAwarded;
          held.holdTicksAwarded = ticksExpected;
          this.score += gained;
          this.renderer.spawnFloatingBonus(l, tipY - 34, `+${gained}`);
          this._emitHud(false, true);
        }

        if (held.holdProgress >= 1) {
          held.state = 'hit';
          held.hitVisualTime = this.visualTime;
          this.score += 2;
          this.renderer.spawnHitBurst(l, Math.max(60, bottomY - h), 'PERFECT', '#ffd447');
          this.activeHoldByLane[l] = null;
          this._emitHud(false, true);
        }
      }

      // 3. Check for any unhit tile scrolling off the bottom of the screen!
      for (const tile of this.tiles) {
        if (tile.state !== 'pending') continue;
        const h = this._getTileHeight(tile, layout);
        const bottomY = layout.judgeY - (tile.beat - this.currentBeat) * layout.pxPerBeat;

        // Miss when the tile's front edge drops clearly past the screen bottom
        if (bottomY > layout.H + Math.min(layout.tapTileH * 0.65, h * 0.65)) {
          tile.state = 'missed'; // slides off in red while the song goes on
          this._slip();
        }
      }

      // 4. Seamless Star 1/2/3 -> Crown 1/2/3 Endless Speed-Up Progression!
      this._updateProgression();

      // Leave time for the last note to ring and for late taps to be judged.
      if (this.song.singlePass) {
        if (this.currentBeat >= this.loopTotalBeats + 0.35 * bps) {
          this.finishToResults();
          return;
        }
      } else if (this.currentBeat > this.nextLoopStartBeat - 14) {
        this._appendNextLoop();
      }

      // 6. Prune ancient off-screen completed tiles to keep 120fps forever
      if (this.tiles.length > 140) {
        const pruneBeat = this.currentBeat - 12;
        while (this.tiles.length > 60 && this.tiles[0].beat + this.tiles[0].duration < pruneBeat && this.tiles[0].state !== 'pending') {
          this.tiles.shift();
        }
      }

      this._emitHud(false, false);
    }

    /** A tap tells how fast the player is going and where they are against the line. */
    _learnTiming(tile, shift) {
      if (!this.followsTaps) return; // with drums everything stays on the clock
      const bps = this.getBps();
      if (!tile.isStartTile && tile.beat > this.backTile) {
        if (this.backTapped) {
          const beats = tile.beat - this.tapBeat;
          const seconds = beats / bps + shift - this.tapShift; // since the last tap
          const promised = (beats * this.pace) / bps;
          this.sway += (Math.min(0.2, Math.abs(seconds - promised)) - this.sway) * 0.2;
          const pace = Math.max(0.6, Math.min(1.4, (seconds * bps) / beats));
          this.pace += (pace - this.pace) * 0.6;
        }
        this.late += (Math.max(0, Math.min(0.5, shift)) - this.late) * 0.4;
        this.ahead += (Math.max(0, -shift) - this.ahead) * 0.35;
      } else if (!tile.isStartTile && !this.backTapped) {
        // The left hand had already gone on without this tap, so it has to wait longer for them
        this.late += (Math.max(0, Math.min(0.5, shift)) - this.late) * 0.4;
      }
      this._startBacking(tile.beat, shift);
      this.backTapped = true;
      this.tapBeat = tile.beat;
      this.tapShift = shift;
    }

    /** Moves the left hand on to the given tile; leftovers of earlier tiles are dropped. */
    _startBacking(tileBeat, shift) {
      if (!this.followsTaps || tileBeat <= this.backTile) return;
      this.backTile = tileBeat;
      this.backShift = shift;
      while (this.accompCursor < this.accomp.length && this.accomp[this.accompCursor].beat < tileBeat - 0.001) {
        this.accompCursor++;
      }
    }

    /**
     * Someone who keeps running ahead wants the song faster: it picks up, by a fifth at most, and
     * settles again once the taps are back near the line. Songs with drums keep a strict beat.
     */
    _followTempo(dt) {
      const want = this.followsTaps ? 1 + Math.max(0, Math.min(0.2, (this.ahead - 0.1) * 0.8)) : 1;
      const step = 0.2 * dt;
      this.tempoFollow += Math.max(-step, Math.min(step, want - this.tempoFollow));
    }

    /**
     * The left hand plays like an accompanist: it lands exactly with each tap and goes on at the
     * pace of the last few taps, not at the pace on paper.
     * @param tapBeat set when called from a tap: whatever is due sounds with it, not a frame later
     */
    _scheduleAccomp(tapBeat = null) {
      const bps = this.getBps();
      const lookaheadBeats = 0.12 * bps;
      const frameTime = window.MT.Audio.ctxTimeAt(this.lastFrameTs);
      while (this.accompCursor < this.accomp.length) {
        const ev = this.accomp[this.accompCursor];
        let beat = ev.beat;
        if (ev.tileBeat !== null) {
          if (ev.tileBeat > this.backTile) {
            // Not tapped yet: wait until the tile has passed the line and the player's own pace has
            // run out, plus a moment, then go on without them. While tiles are going by untouched
            // there is nobody to wait for.
            const due = ev.tileBeat + this.late * bps;
            const promised = this.backTile + this.backShift * bps + (ev.tileBeat - this.backTile) * this.pace;
            const wait = Math.max(0.05, Math.min(0.16, this.sway * 2.5));
            if (this.currentBeat < (this.backTapped ? Math.max(due, promised) + wait * bps : due - lookaheadBeats)) break;
            this._startBacking(ev.tileBeat, Math.max(this.late, (this.currentBeat - ev.tileBeat) / bps));
            this.backTapped = false;
            this.pace = 1;
            this.ahead *= 0.5;
          }
          beat = this.backTapped
            ? this.backTile + this.backShift * bps + (ev.beat - this.backTile) * this.pace
            : ev.beat + (this.backShift + (this.late - this.backShift) * ev.tileFrac) * bps;
        } else {
          beat += this.late * ev.tileFrac * bps;
        }
        if (beat > this.currentBeat + lookaheadBeats) break;
        this.accompCursor++;
        const lateSec = (this.currentBeat - beat) / bps;
        if (lateSec > (ev.drum ? 0.06 : 0.25)) continue; // stale after a stall
        const withTap = tapBeat !== null && ev.tileBeat !== null && Math.abs(beat - tapBeat) < 0.02;
        const when = withTap ? window.MT.Audio.getTime() : frameTime - lateSec;
        if (ev.drum) {
          window.MT.Audio.playDrum(ev.drum, ev.vel ?? 0.72, when);
        } else if (ev.notes) {
          window.MT.Audio.playAccomp(ev.notes, {
            when,
            duration: (ev.duration || 1) / bps,
            style: ev.style || this.song.accompStyle,
            velocity: ev.vel ?? 0.44
          });
        }
      }
    }

    /**
     * Each lap has three checkpoints. A star (later a crown) is earned when at least 60% of the
     * section before it was played cleanly, so letting the song run by itself earns nothing.
     * A missing one can be won on the next lap; the speed only climbs once all three stars are in.
     */
    _updateProgression() {
      const loopLen = Math.max(16, this.loopTotalBeats);
      const crownStage = this.isCrownStage;
      const points = crownStage ? [0.33, 0.66, 0.98] : [0.333, 0.666, 0.985];
      const marks = crownStage ? this.crownMarks : this.starMarks;
      const stageLen = crownStage ? loopLen * 1.15 : loopLen;
      const step = (this.diffMode && this.diffMode.crownStep) || 0.15;

      while (this.checkpoint < 3 && this.currentBeat - this.stageStartBeat >= points[this.checkpoint] * stageLen) {
        const clean = this.sectionHits >= this.sectionSlips * 1.5;
        this.sectionHits = 0;
        this.sectionSlips = 0;
        const i = this.checkpoint++;
        if (!clean || marks[i]) continue;
        marks[i] = true;
        if (crownStage) {
          this.crownsEarned += 1;
          window.MT.Audio.playCrown();
        } else {
          this.starsEarned += 1;
          window.MT.Audio.playStar();
        }
        this.renderer.spawnMilestoneConfetti(crownStage);
        if (!crownStage && this.isCrownStage) {
          this.stageStartBeat = this.currentBeat;
          this.crownStartBeat = this.currentBeat;
          this.checkpoint = 0;
          this._setLoopSpeed(2, step); // the crown lap already runs one step faster
          this.renderer.showBanner(
            window.MT.t('crown_mode_banner'),
            `${window.MT.t('speed_up_banner')} ${this.getEffectiveSpeed().toFixed(2)}x`,
            '#ffd447'
          );
          this._emitHud(true);
          return;
        }
        this._emitHud(true);
      }

      if (this.song.singlePass) return;

      // Lap over with something still missing: go round again for it
      const lapLen = crownStage ? stageLen : loopLen + 2;
      if (this.checkpoint === 3 && !marks.every(Boolean) && this.currentBeat - this.stageStartBeat >= lapLen) {
        this.stageStartBeat += lapLen;
        this.checkpoint = 0;
        if (!crownStage) this.renderer.showBanner(window.MT.t('retry_banner'), window.MT.t('retry_banner_sub'), '#7fe3ff');
      }

      // Endless speed-up, one step per lap of crown mode
      if (crownStage) {
        const lap = Math.floor((this.currentBeat - this.crownStartBeat) / (loopLen + 2)) + 2;
        if (lap > this.loopIndex) {
          this._setLoopSpeed(lap, step);
          this.renderer.showBanner(
            window.MT.t('speed_up_banner'),
            `ENDLESS ${lap - 1} · ${this.getEffectiveSpeed().toFixed(2)}x`,
            '#ff8a3d'
          );
          this._emitHud(true);
        }
      }
    }

    _setLoopSpeed(lap, step) {
      this.loopIndex = lap;
      this.loopSpeedMult = Math.min(1.9, 1 + (lap - 1) * step);
      this.peakSpeed = Math.max(this.peakSpeed, this.getEffectiveSpeed());
      window.MT.Audio.setTempo(this.getBps());
    }

    _appendNextLoop() {
      const nextIdx = this.builtLoopCount++;
      const built = window.MT.buildSongChart(this.song, nextIdx, this.nextLoopStartBeat, this.diffMode ? this.diffMode.id : 'normal');
      this.tiles.push(...built.tiles);
      this.accomp.push(...built.accomp);
      this.nextLoopStartBeat += built.totalBeats + 2.0;
    }

    _getTileHeight(tile, layout) {
      if (tile.isHold) return tile.visualDur * layout.pxPerBeat;
      return Math.min(layout.tapTileH, tile.gap * layout.pxPerBeat - 3);
    }

    _getActiveTheme() {
      const s = window.MT.Store.getSettings();
      return window.MT.getTheme(s.theme, this.song ? this.song.theme : 'aurora');
    }

    _renderStage() {
      const layout = this.getLayout();
      const settings = window.MT.Store.getSettings();
      const theme = this._getActiveTheme();
      const tileStyle = window.MT.getTileStyle(settings.tileStyle);

      const visibleTiles = [];
      let resting = false;
      for (const tile of this.tiles) {
        // A full bar of silence can leave the stage empty. Show a cue until
        // the next tile enters from the top, without covering playable notes.
        if (!this.accomp.length && tile.gap - tile.duration >= 4 &&
            this.currentBeat >= tile.beat + tile.duration &&
            this.currentBeat < tile.beat + tile.gap - layout.judgeY / layout.pxPerBeat) {
          resting = true;
        }
        const h = this._getTileHeight(tile, layout);
        const bottomY = layout.judgeY - (tile.beat - this.currentBeat) * layout.pxPerBeat;
        const topY = bottomY - h;
        if (bottomY < -20) break; // sorted ascending in beat
        if (topY > layout.H + 80) continue;
        visibleTiles.push({ tile, topY, bottomY, h });
      }

      this.renderer.render({
        visualTime: this.visualTime,
        beat: this.currentBeat,
        phase: this.phase,
        judgeY: layout.judgeY,
        tapTileH: layout.tapTileH,
        theme,
        tileStyle,
        visibleTiles,
        resting,
        lanePressGlow: this.lanePressGlow,
        showKeyHints: settings.showKeyHints && this.hasKeyboard,
        keyLabels: settings.keyLabels,
        combo: this.combo,
        lastJudgment: this.lastJudgment,
        judgmentAge: this.judgmentAge,
        errorTile: this.errorTile,
        countdownText: this.countdownText,
        countdownLeft: this.countdownLeft
      });
    }

    _emitHud(forceMilestone, scorePop = false) {
      if (!this.cb.onHudUpdate || !this.song) return;
      const loopLen = Math.max(16, this.loopTotalBeats);
      const isCrownStage = this.isCrownStage;
      const stageLen = isCrownStage ? loopLen * 1.15 : loopLen;
      const progress = Math.max(0, Math.min(1, (this.currentBeat - this.stageStartBeat) / stageLen));
      this.cb.onHudUpdate({
        score: this.score,
        scorePop,
        progress,
        isCrownStage,
        marks: isCrownStage ? this.crownMarks : this.starMarks,
        speed: this.getEffectiveSpeed(),
        diffBadge: this.diffMode ? this.diffMode.badge : 'NORMAL',
        songTitle: this.song.title,
        forceMilestone
      });
    }
  }

  window.MT.GameEngine = GameEngine;
})();
