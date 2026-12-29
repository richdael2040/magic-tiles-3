// Canvas renderer. Everything expensive (scenery, tiles, glows, judgement text) is drawn once
// into a sprite; a frame is almost entirely drawImage calls, with no shadowBlur in the loop.
window.MT = window.MT || {};

(function () {
  const TAU = Math.PI * 2;
  const PAD = 18; // room around tile sprites for shadow and glow
  const JUDGE = {
    PERFECT: { stops: ['#fffbe0', '#ffdc5e', '#ff9d2e'], glow: '#ffc23d' },
    GREAT: { stops: ['#f0fff8', '#7bf5c4', '#1fcf93'], glow: '#35e3a6' },
    COOL: { stops: ['#f2fbff', '#a4e0ff', '#4db4f5'], glow: '#5cc4ff' },
    MISS: { stops: ['#ffe3e8', '#ff8198', '#e8284f'], glow: '#ff3d63' }
  };
  const FONT = 'Outfit, "Noto Sans KR", sans-serif';
  const CROWN_ACCENT = '#ffd25e';

  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const easeOutBack = (t) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);

  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  function roundRect(c, x, y, w, h, r) {
    const k = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + k, y);
    c.arcTo(x + w, y, x + w, y + h, k);
    c.arcTo(x + w, y + h, x, y + h, k);
    c.arcTo(x, y + h, x, y, k);
    c.arcTo(x, y, x + w, y, k);
    c.closePath();
  }

  function sparkle(c, x, y, r) {
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * TAU) / 4 - TAU / 4;
      const b = a + TAU / 8;
      c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      c.lineTo(x + Math.cos(b) * r * 0.2, y + Math.sin(b) * r * 0.2);
    }
    c.closePath();
    c.fill();
  }

  class StageRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.width = 420;
      this.height = 780;
      this.dpr = 1;
      this.theme = null;
      this.scene = null;
      this.crownScene = null;
      this.sprites = new Map();
      this.fxSprites = new Map();
      this.motes = Array.from({ length: 22 }, () => ({
        x: Math.random(), y: Math.random(), s: 0.5 + Math.random(), p: Math.random() * TAU
      }));
      this.twinkles = Array.from({ length: 16 }, () => ({
        x: Math.random(), y: Math.pow(Math.random(), 1.5) * 0.45, s: 0.5 + Math.random(), p: Math.random() * TAU
      }));
      this.resetVfx();
    }

    // ==================== SETUP ====================
    resize() {
      // clientWidth ignores the opening zoom animation; a bounding rect taken mid-zoom is too small
      const box = this.canvas.parentElement;
      this.width = Math.max(280, box.clientWidth);
      this.height = Math.max(460, box.clientHeight);
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.sprites.clear();
      this.scene = null;
      if (this.theme) this.setTheme(this.theme);
    }

    setTheme(theme) {
      const key = `${theme.id}|${this.width}|${this.height}|${this.dpr}`;
      if (this.scene && this.sceneKey === key) return;
      this.theme = theme;
      this.sceneKey = key;
      this.sprites.clear();
      this.scene = window.MT.paintScene(theme.id, false, this.width, this.height, this.dpr);
      this.crownScene = window.MT.paintScene(theme.id, true, this.width, this.height, this.dpr);
      this.drift = window.MT.sceneDrift(theme.id);
    }

    resetVfx() {
      this.particles = [];
      this.rings = [];
      this.beams = [];
      this.floatTexts = [];
      this.banner = null;
      this.flash = 0;
      this.crownBlend = 0;
      this.shake = 0;
      this.comboPop = 0;
    }

    // ==================== SPRITES ====================
    _sprite(map, key, w, h, draw) {
      let s = map.get(key);
      if (!s) {
        if (map.size > 90) map.clear();
        s = document.createElement('canvas');
        s.width = Math.ceil(w * this.dpr);
        s.height = Math.ceil(h * this.dpr);
        const c = s.getContext('2d');
        c.scale(this.dpr, this.dpr);
        draw(c);
        map.set(key, s);
      }
      return s;
    }

    _glow(color) {
      return this._sprite(this.fxSprites, `glow${color}`, 64, 64, (c) => {
        const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.18, rgba(color, 0.95));
        g.addColorStop(0.45, rgba(color, 0.32));
        g.addColorStop(1, rgba(color, 0));
        c.fillStyle = g;
        c.fillRect(0, 0, 64, 64);
      });
    }

    _star(color) {
      return this._sprite(this.fxSprites, `star${color}`, 48, 48, (c) => {
        const g = c.createRadialGradient(24, 24, 0, 24, 24, 24);
        g.addColorStop(0, rgba(color, 0.55));
        g.addColorStop(0.5, rgba(color, 0));
        c.fillStyle = g;
        c.fillRect(0, 0, 48, 48);
        c.fillStyle = '#ffffff';
        sparkle(c, 24, 24, 22);
      });
    }

    _ring(color) {
      return this._sprite(this.fxSprites, `ring${color}`, 200, 200, (c) => {
        const g = c.createRadialGradient(100, 100, 62, 100, 100, 99);
        g.addColorStop(0, rgba(color, 0));
        g.addColorStop(0.72, rgba(color, 0.38));
        g.addColorStop(0.86, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.93, rgba(color, 0.5));
        g.addColorStop(1, rgba(color, 0));
        c.fillStyle = g;
        c.fillRect(0, 0, 200, 200);
      });
    }

    _beam(color) {
      return this._sprite(this.fxSprites, `beam${color}`, 64, 256, (c) => {
        const g = c.createLinearGradient(0, 256, 0, 0);
        g.addColorStop(0, rgba(color, 0.9));
        g.addColorStop(0.3, rgba(color, 0.35));
        g.addColorStop(1, rgba(color, 0));
        c.fillStyle = g;
        c.fillRect(0, 0, 64, 256);
        // Fade the two long edges
        c.globalCompositeOperation = 'destination-in';
        const e = c.createLinearGradient(0, 0, 64, 0);
        e.addColorStop(0, 'rgba(0,0,0,0.25)');
        e.addColorStop(0.5, 'rgba(0,0,0,1)');
        e.addColorStop(1, 'rgba(0,0,0,0.25)');
        c.fillStyle = e;
        c.fillRect(0, 0, 64, 256);
      });
    }

    _petal() {
      return this._sprite(this.fxSprites, 'petal', 24, 24, (c) => {
        const g = c.createLinearGradient(4, 2, 18, 22);
        g.addColorStop(0, '#fff2f7');
        g.addColorStop(1, '#ff9fc4');
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(12, 22);
        c.bezierCurveTo(0, 15, 3, 3, 9.5, 2);
        c.lineTo(12, 5);
        c.lineTo(14.5, 2);
        c.bezierCurveTo(21, 3, 24, 15, 12, 22);
        c.fill();
      });
    }

    /** Tile artwork. kind: tap | double | hit | miss | start | hold | fill */
    _tile(kind, w, h, style, accent) {
      const H = Math.round(h);
      return this._sprite(this.sprites, `${kind}|${H}|${style.id}|${accent}`, w + PAD * 2, H + PAD * 2, (c) => {
        c.translate(PAD, PAD);
        const r = Math.min(13, H * 0.2);
        const body = (stops) => {
          const g = c.createLinearGradient(0, 0, 0, H);
          stops.forEach(([p, col]) => g.addColorStop(p, col));
          return g;
        };
        const rim = (stops, lw) => {
          roundRect(c, lw / 2, lw / 2, w - lw, H - lw, r - lw / 2);
          c.strokeStyle = body(stops);
          c.lineWidth = lw;
          c.stroke();
        };
        const shadow = (color, blur, dy) => {
          c.save();
          c.shadowColor = color;
          c.shadowBlur = blur * this.dpr;
          c.shadowOffsetY = dy * this.dpr;
          roundRect(c, 0, 0, w, H, r);
          c.fillStyle = '#000';
          c.fill();
          c.restore();
        };

        if (kind === 'hit') {
          roundRect(c, 0, 0, w, H, r);
          c.fillStyle = body([[0, 'rgba(255,255,255,0.75)'], [1, rgba(accent, 0.55)]]);
          c.fill();
          rim([[0, '#ffffff'], [1, '#ffffff']], 2);
          return;
        }
        if (kind === 'miss') {
          shadow('rgba(255,30,70,0.9)', 16, 0);
          roundRect(c, 0, 0, w, H, r);
          c.fillStyle = body([[0, '#ff6d86'], [0.5, '#f0284f'], [1, '#a80d33']]);
          c.fill();
          rim([[0, '#ffd3da'], [1, '#ff7f96']], 2);
          return;
        }
        if (kind === 'fill') {
          roundRect(c, 0, 0, w, H, r);
          c.fillStyle = body([[0, '#ffffff'], [0.2, style.holdFillB || accent], [1, style.holdFillA || accent]]);
          c.fill();
          c.save();
          c.clip();
          const s = c.createLinearGradient(0, 0, w, 0);
          s.addColorStop(0, 'rgba(255,255,255,0.55)');
          s.addColorStop(0.22, 'rgba(255,255,255,0.05)');
          s.addColorStop(0.5, 'rgba(255,255,255,0.35)');
          s.addColorStop(0.78, 'rgba(255,255,255,0.05)');
          s.addColorStop(1, 'rgba(255,255,255,0.4)');
          c.fillStyle = s;
          c.fillRect(0, 0, w, H);
          c.restore();
          rim([[0, '#ffffff'], [1, 'rgba(255,255,255,0.8)']], 1.6);
          return;
        }

        if (kind === 'double' || kind === 'start') shadow(rgba(accent, 0.95), 15, 0);
        shadow('rgba(3,6,22,0.55)', 13, 6);

        const top = kind === 'hold' ? style.holdTop : style.tapTop;
        const bot = kind === 'hold' ? style.holdBot : style.tapBot;
        roundRect(c, 0, 0, w, H, r);
        c.fillStyle = kind === 'start'
          ? body([[0, '#ffffff'], [0.16, accent], [1, '#1d4fd8']])
          : body([[0, top], [0.55, bot], [1, bot]]);
        c.fill();

        c.save();
        c.clip();
        // Lacquer: a broad curved reflection on the upper half
        const gloss = c.createLinearGradient(0, 0, w * 0.6, H * 0.7);
        gloss.addColorStop(0, 'rgba(255,255,255,0.3)');
        gloss.addColorStop(0.5, 'rgba(255,255,255,0.07)');
        gloss.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = gloss;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(w, 0);
        c.lineTo(w, H * 0.2);
        c.quadraticCurveTo(w * 0.55, H * 0.34, 0, H * 0.62);
        c.closePath();
        c.fill();
        if (kind !== 'start') {
          // Stage light bounces off the front edge of the key
          const lip = Math.min(10, H * 0.12);
          const bounce = c.createRadialGradient(w / 2, H + 6, 0, w / 2, H + 6, w * 0.72);
          bounce.addColorStop(0, rgba(accent, kind === 'double' ? 0.75 : 0.42));
          bounce.addColorStop(1, rgba(accent, 0));
          c.fillStyle = bounce;
          c.fillRect(0, 0, w, H);
          c.fillStyle = 'rgba(255,255,255,0.1)';
          c.fillRect(0, H - lip, w, 1);
          c.fillStyle = 'rgba(0,0,0,0.28)';
          c.fillRect(0, H - lip + 1, w, lip);
        }
        if (kind === 'hold') {
          const cx = w / 2;
          const headY = H - Math.min(34, H * 0.2);
          const line = c.createLinearGradient(0, 18, 0, headY);
          line.addColorStop(0, rgba(accent, 0.15));
          line.addColorStop(1, rgba(accent, 0.9));
          c.fillStyle = line;
          roundRect(c, cx - 2, 18, 4, headY - 18, 2);
          c.fill();
          c.fillStyle = 'rgba(255,255,255,0.85)';
          c.beginPath();
          c.arc(cx, 18, 4, 0, TAU);
          c.fill();
          const halo = c.createRadialGradient(cx, headY, 4, cx, headY, 30);
          halo.addColorStop(0, rgba(accent, 0.75));
          halo.addColorStop(1, rgba(accent, 0));
          c.fillStyle = halo;
          c.fillRect(0, headY - 30, w, 60);
          c.strokeStyle = '#ffffff';
          c.lineWidth = 2.4;
          c.beginPath();
          c.arc(cx, headY, 14, 0, TAU);
          c.stroke();
          c.fillStyle = '#ffffff';
          c.beginPath();
          c.arc(cx, headY, 7, 0, TAU);
          c.fill();
        }
        c.restore();
        rim(kind === 'double' || kind === 'start'
          ? [[0, '#ffffff'], [0.4, accent], [1, accent]]
          : [[0, 'rgba(255,255,255,0.6)'], [0.3, style.tapBorder], [1, rgba(accent, 0.65)]], kind === 'double' ? 2 : 1.3);
      });
    }

    _judgeText(name) {
      return this._sprite(this.fxSprites, `judge${name}`, 260, 80, (c) => {
        const j = JUDGE[name];
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = `italic 900 38px ${FONT}`;
        c.lineJoin = 'round';
        c.shadowColor = rgba(j.glow, 0.9);
        c.shadowBlur = 16 * this.dpr;
        c.strokeStyle = 'rgba(16,14,46,0.85)';
        c.lineWidth = 7;
        c.strokeText(name, 130, 41);
        c.shadowBlur = 0;
        const g = c.createLinearGradient(0, 24, 0, 57);
        j.stops.forEach((s, i) => g.addColorStop(i / 2, s));
        c.fillStyle = g;
        c.fillText(name, 130, 41);
      });
    }

    // ==================== EFFECTS ====================
    _spark(x, y, opts) {
      if (this.particles.length > 240) this.particles.shift();
      const life = opts.life || 0.5;
      this.particles.push(Object.assign({ x, y, vx: 0, vy: 0, size: 8, g: 0, drag: 2.6, spin: 0, rot: 0, life, max: life }, opts));
    }

    spawnHitBurst(lane, y, judgment, accentColor) {
      const laneW = this.width / 4;
      const x = (lane + 0.5) * laneW;
      const perfect = judgment === 'PERFECT';
      const accent = this.crownBlend > 0.5 ? CROWN_ACCENT : accentColor || '#66e0ff';
      const color = perfect ? accent : judgment === 'GREAT' ? '#4ef2b8' : '#a4e0ff';
      this.rings.push({ x, y, r0: laneW * 0.25, r1: laneW * (perfect ? 0.98 : 0.72), t: 0, dur: 0.38, color });
      this.beams.push({ lane, y, t: 0, dur: perfect ? 0.34 : 0.24, color });
      const n = perfect ? 14 : 8;
      for (let i = 0; i < n; i++) {
        const a = (TAU * i) / n + Math.random() * 0.5;
        const v = 130 + Math.random() * 260;
        this._spark(x, y, {
          vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50, size: 9 + Math.random() * 13, g: 260, drag: 3.4,
          life: 0.32 + Math.random() * 0.34, sprite: i % 3 === 0 ? 'star' : 'glow', color, spin: (Math.random() - 0.5) * 9
        });
      }
    }

    spawnHoldSparkle(lane, y, color) {
      const laneW = this.width / 4;
      this._spark((lane + 0.5 + (Math.random() - 0.5) * 0.8) * laneW, y, {
        vx: (Math.random() - 0.5) * 120, vy: -90 - Math.random() * 190, size: 8 + Math.random() * 11, g: 210,
        life: 0.35 + Math.random() * 0.3, sprite: Math.random() < 0.4 ? 'star' : 'glow',
        color: this.crownBlend > 0.5 ? CROWN_ACCENT : color, spin: 5
      });
    }

    spawnMilestoneConfetti(isCrown) {
      this.flash = 1;
      const colors = isCrown ? ['#ffd25e', '#ff8a3c', '#ff5ca8', '#ffffff'] : ['#ffd25e', '#54dcff', '#c79bff', '#ff8fc0'];
      for (let i = 0; i < 70; i++) {
        const left = i % 2 === 0;
        this._spark(left ? -8 : this.width + 8, this.height * (0.42 + Math.random() * 0.12), {
          vx: (left ? 1 : -1) * (120 + Math.random() * 380), vy: -260 - Math.random() * 420, size: 5 + Math.random() * 6,
          g: 620, drag: 1.1, life: 1.1 + Math.random() * 0.9, sprite: 'paper', color: colors[i % colors.length],
          rot: Math.random() * TAU, spin: (Math.random() - 0.5) * 16
        });
      }
    }

    spawnFloatingBonus(lane, y, text) {
      this.floatTexts.push({ x: (lane + 0.5) * (this.width / 4), y, text, life: 0.6, max: 0.6 });
    }

    showBanner(title, subtitle, color = CROWN_ACCENT) {
      this.banner = { title, subtitle, color, t: 0, dur: 1.9 };
    }

    updateVfx(dt, isCrownMode) {
      this.crownBlend += ((isCrownMode ? 1 : 0) - this.crownBlend) * Math.min(1, dt * 2.2);
      if (Math.abs(this.crownBlend - (isCrownMode ? 1 : 0)) < 0.004) this.crownBlend = isCrownMode ? 1 : 0;
      this.flash = Math.max(0, this.flash - dt * 2.4);
      this.shake = Math.max(0, this.shake - dt * 2.8);
      this.comboPop = Math.max(0, this.comboPop - dt * 6);

      const age = (list) => {
        for (let i = list.length - 1; i >= 0; i--) {
          list[i].t += dt;
          if (list[i].t >= list[i].dur) list.splice(i, 1);
        }
      };
      age(this.rings);
      age(this.beams);
      if (this.banner && (this.banner.t += dt) >= this.banner.dur) this.banner = null;

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        const d = Math.exp(-p.drag * dt);
        p.vx *= d;
        p.vy = p.vy * d + p.g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.spin * dt;
      }
      for (let i = this.floatTexts.length - 1; i >= 0; i--) {
        const f = this.floatTexts[i];
        f.life -= dt;
        f.y -= 62 * dt;
        if (f.life <= 0) this.floatTexts.splice(i, 1);
      }
      for (const m of this.motes) {
        m.p += dt * (0.7 + m.s * 0.5);
        const up = this.drift === 'ember' || this.drift === 'spark' || this.drift === 'firefly';
        m.y += dt * (up ? -0.028 : 0.05) * (0.5 + m.s) * (1 + this.crownBlend);
        m.x += dt * Math.sin(m.p) * 0.025 + (this.drift === 'petal' ? dt * 0.03 : 0);
        if (m.y > 1.05) { m.y = -0.05; m.x = Math.random(); }
        if (m.y < -0.05) { m.y = 1.05; m.x = Math.random(); }
        if (m.x > 1.05) m.x = -0.05;
      }
    }

    // ==================== FRAME ====================
    render(state) {
      const c = this.ctx;
      const W = this.width;
      const H = this.height;
      const laneW = W / 4;
      const now = state.visualTime;
      const crown = this.crownBlend;
      const accent = crown > 0.5 ? CROWN_ACCENT : state.theme.accent;
      const live = state.phase === 'playing';
      const pulse = live ? Math.pow(1 - (((state.beat % 1) + 1) % 1), 2.2) : 0; // 1 on the beat
      const heat = clamp01((state.combo - 10) / 50);

      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      if (!this.scene) this.setTheme(state.theme);

      // Scenery, breathing slightly on the beat
      const zoom = 1.012 + pulse * 0.006;
      const sx = (W * (1 - zoom)) / 2;
      const sy = H * (1 - zoom) * 0.8;
      if (crown < 1) c.drawImage(this.scene, sx, sy, W * zoom, H * zoom);
      if (crown > 0) {
        c.globalAlpha = crown;
        c.drawImage(this.crownScene, sx, sy, W * zoom, H * zoom);
        c.globalAlpha = 1;
      }
      this._ambient(c, W, H, now, crown, accent, pulse, heat);

      c.save();
      if (this.shake > 0) {
        const k = this.shake * this.shake * 9;
        c.translate(Math.sin(now * 71) * k, Math.cos(now * 57) * k * 0.6);
      }
      this._lanes(c, W, H, laneW, state, accent, pulse);
      this._connectors(c, laneW, state, accent);
      for (const item of state.visibleTiles) this._drawTile(c, item, laneW, state, accent, now);

      if (state.errorTile) {
        const et = state.errorTile;
        const w = laneW - 6;
        if (Math.floor(et.elapsed * 11) % 2 === 0) {
          const s = this._tile('miss', w, state.tapTileH, state.tileStyle, accent);
          c.drawImage(s, et.lane * laneW + 3 - PAD, et.y - state.tapTileH / 2 - PAD, w + PAD * 2, Math.round(state.tapTileH) + PAD * 2);
        }
      }
      this._effects(c, laneW, H);
      c.restore();

      // Scrim keeps the score readable while tiles pass behind it
      const scrim = c.createLinearGradient(0, 0, 0, 132);
      scrim.addColorStop(0, 'rgba(7,8,30,0.72)');
      scrim.addColorStop(0.6, 'rgba(7,8,30,0.4)');
      scrim.addColorStop(1, 'rgba(7,8,30,0)');
      c.fillStyle = scrim;
      c.fillRect(0, 0, W, 132);

      if (state.showKeyHints) this._keys(c, W, H, laneW, state, accent);
      this._judgement(c, W, H, state, accent);
      if (state.phase === 'waiting_start') this._startHint(c, W, H, now);
      if (this.banner) this._banner(c, W, H);
      if (state.phase === 'countdown' && state.countdownText) this._countdown(c, W, H, state);

      if (state.phase === 'failing' || state.phase === 'revive') {
        const a = Math.max(0.12, 0.42 - state.failElapsed * 0.4);
        const v = c.createRadialGradient(W / 2, H / 2, H * 0.22, W / 2, H / 2, H * 0.7);
        v.addColorStop(0, 'rgba(255,20,60,0)');
        v.addColorStop(1, `rgba(200,8,48,${a * 1.6})`);
        c.fillStyle = v;
        c.fillRect(0, 0, W, H);
      }
      if (this.flash > 0) {
        c.fillStyle = `rgba(255,248,220,${this.flash * this.flash * 0.45})`;
        c.fillRect(0, 0, W, H);
      }
    }

    _ambient(c, W, H, now, crown, accent, pulse, heat) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      const star = this._star('#ffffff');
      for (const t of this.twinkles) {
        const a = Math.pow(0.5 + 0.5 * Math.sin(now * (0.8 + t.s) + t.p), 3);
        const r = 5 + t.s * 7;
        c.globalAlpha = a * (0.45 + crown * 0.4);
        c.drawImage(star, t.x * W - r, t.y * H - r, r * 2, r * 2);
      }
      // Stage wash on the beat; grows with the combo
      const wash = this._glow(accent);
      c.globalAlpha = 0.1 + pulse * 0.16 + heat * 0.12;
      c.drawImage(wash, -W * 0.45, H * 0.52, W * 1.9, H * 0.72);
      if (heat > 0) {
        c.globalAlpha = heat * (0.16 + pulse * 0.2);
        c.drawImage(wash, -W * 0.42, H * 0.05, W * 0.62, H * 0.95);
        c.drawImage(wash, W * 0.8, H * 0.05, W * 0.62, H * 0.95);
      }
      const petal = this.drift === 'petal';
      const mote = petal ? this._petal() : this._glow(crown > 0.5 ? CROWN_ACCENT : this.drift === 'snow' ? '#ffffff' : accent);
      if (petal) c.globalCompositeOperation = 'source-over';
      for (const m of this.motes) {
        const r = petal ? 5 + m.s * 4 : 3 + m.s * 4;
        c.globalAlpha = petal ? 0.85 : 0.3 + 0.4 * Math.abs(Math.sin(m.p));
        if (petal) {
          c.save();
          c.translate(m.x * W, m.y * H);
          c.rotate(m.p);
          c.scale(1, 0.55 + 0.45 * Math.sin(m.p * 1.7));
          c.drawImage(mote, -r, -r, r * 2, r * 2);
          c.restore();
        } else {
          c.drawImage(mote, m.x * W - r, m.y * H - r, r * 2, r * 2);
        }
      }
      c.restore();
    }

    _lanes(c, W, H, laneW, state, accent, pulse) {
      // A light veil lifts the lanes off dark scenery so black tiles keep their contrast
      const veil = c.createLinearGradient(0, 0, 0, H);
      veil.addColorStop(0, 'rgba(255,255,255,0.02)');
      veil.addColorStop(0.55, 'rgba(255,255,255,0.13)');
      veil.addColorStop(1, 'rgba(255,255,255,0.05)');
      c.fillStyle = veil;
      c.fillRect(0, 0, W, H);

      const line = c.createLinearGradient(0, 0, 0, H);
      line.addColorStop(0, 'rgba(255,255,255,0.05)');
      line.addColorStop(0.6, 'rgba(255,255,255,0.42)');
      line.addColorStop(1, 'rgba(255,255,255,0.12)');
      c.fillStyle = line;
      for (let l = 1; l < 4; l++) c.fillRect(Math.round(l * laneW) - 0.5, 0, 1, H);

      c.save();
      c.globalCompositeOperation = 'lighter';
      const beam = this._beam(accent);
      for (let l = 0; l < 4; l++) {
        const a = state.lanePressGlow[l];
        if (a <= 0.01) continue;
        c.globalAlpha = a * 0.42;
        c.drawImage(beam, l * laneW, H * 0.38, laneW, H * 0.62);
      }
      // Judgement line
      const y = state.judgeY;
      const g = this._glow(accent);
      c.globalAlpha = 0.34 + pulse * 0.4;
      c.drawImage(g, -W * 0.2, y - 15, W * 1.4, 30);
      c.restore();
      c.fillStyle = 'rgba(255,255,255,0.75)';
      c.fillRect(0, y - 0.75, W, 1.5);
    }

    _connectors(c, laneW, state, accent) {
      const pairs = new Map();
      for (const it of state.visibleTiles) {
        if (!it.tile.isDouble || it.tile.state !== 'pending') continue;
        const mate = pairs.get(it.tile.pairId);
        if (!mate) {
          pairs.set(it.tile.pairId, it);
          continue;
        }
        const x0 = (Math.min(mate.tile.lane, it.tile.lane) + 1) * laneW - 4;
        const x1 = Math.max(mate.tile.lane, it.tile.lane) * laneW + 4;
        const y = it.bottomY - Math.min(it.h, state.tapTileH) / 2;
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = rgba(accent, 0.3);
        c.fillRect(x0, y - 5, x1 - x0, 10);
        c.fillStyle = 'rgba(255,255,255,0.85)';
        c.fillRect(x0, y - 1, x1 - x0, 2);
        c.restore();
      }
    }

    _drawTile(c, item, laneW, state, accent, now) {
      const { tile, topY, h } = item;
      const w = laneW - 6;
      const x = tile.lane * laneW + 3;
      const style = state.tileStyle;
      const H = Math.round(h);
      const blit = (kind) => c.drawImage(this._tile(kind, w, h, style, accent), x - PAD, topY - PAD, w + PAD * 2, H + PAD * 2);

      if (tile.state === 'missed') {
        if (Math.floor(state.failElapsed * 11) % 2 === 0) blit('miss');
        else {
          c.globalAlpha = 0.3;
          blit('miss');
          c.globalAlpha = 1;
        }
        return;
      }

      if (tile.state === 'hit') {
        const p = (now - tile.hitVisualTime) / (tile.isHold ? 0.3 : 0.26);
        if (p >= 1) return;
        const grow = 1 + p * 0.1;
        c.save();
        c.globalAlpha = (1 - p) * (1 - p) * 0.95;
        c.translate(x + w / 2, topY + h / 2);
        c.scale(grow, tile.isHold ? 1 : grow);
        c.drawImage(this._tile(tile.isHold ? 'fill' : 'hit', w, h, style, accent), -w / 2 - PAD, -h / 2 - PAD, w + PAD * 2, H + PAD * 2);
        c.restore();
        return;
      }

      if (tile.isStartTile) {
        const beat = 0.5 + 0.5 * Math.sin(now * 4);
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = 0.35 + beat * 0.35;
        c.drawImage(this._glow(accent), x - w * 0.55, topY - h * 0.45, w * 2.1, h * 1.9);
        c.restore();
        blit('start');
        const cx = x + w / 2;
        const cy = topY + h * 0.42;
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.moveTo(cx - 9, cy - 14);
        c.lineTo(cx + 15, cy);
        c.lineTo(cx - 9, cy + 14);
        c.closePath();
        c.fill();
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = `900 17px ${FONT}`;
        c.fillText(window.MT.t('start_tile_text'), cx, topY + h * 0.76);
        return;
      }

      if (!tile.isHold) {
        blit(tile.isDouble ? 'double' : 'tap');
        return;
      }

      blit('hold');
      if (tile.state !== 'holding') return;
      // Fill from the bottom edge up to the finger
      const s = this._tile('fill', w, h, style, accent);
      const filled = H * clamp01(tile.holdProgress);
      const srcY = (PAD + H - filled) * this.dpr;
      const srcH = Math.min(s.height - srcY, (filled + PAD) * this.dpr);
      const contact = topY + h - filled;
      c.drawImage(s, 0, srcY, s.width, srcH, x - PAD, contact, w + PAD * 2, srcH / this.dpr);
      c.save();
      c.globalCompositeOperation = 'lighter';
      const flick = 0.85 + 0.15 * Math.sin(now * 40);
      c.globalAlpha = flick;
      c.drawImage(this._glow(accent), x - w * 0.4, contact - 36, w * 1.8, 72);
      c.globalAlpha = flick * 0.9;
      c.drawImage(this._glow('#ffffff'), x - w * 0.1, contact - 9, w * 1.2, 18);
      c.restore();
    }

    _effects(c, laneW, H) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (const b of this.beams) {
        const p = b.t / b.dur;
        c.globalAlpha = (1 - p) * 0.8;
        const h = H * 0.42 * (0.6 + p * 0.6);
        c.drawImage(this._beam(b.color), b.lane * laneW + laneW * p * 0.18, b.y - h, laneW * (1 - p * 0.36), h);
      }
      for (const r of this.rings) {
        const p = r.t / r.dur;
        const rad = r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - p, 3));
        c.globalAlpha = (1 - p) * 0.95;
        c.drawImage(this._ring(r.color), r.x - rad, r.y - rad, rad * 2, rad * 2);
        if (p < 0.4) {
          const f = laneW * 0.75;
          c.globalAlpha = (1 - p / 0.4) * 0.8;
          c.drawImage(this._glow(r.color), r.x - f, r.y - f, f * 2, f * 2);
        }
      }
      for (const p of this.particles) {
        if (p.sprite === 'paper') continue;
        const k = p.life / p.max;
        c.globalAlpha = Math.min(1, k * 1.6);
        const s = p.size * (0.5 + 0.5 * k);
        if (p.sprite === 'star') {
          c.save();
          c.translate(p.x, p.y);
          c.rotate(p.rot);
          c.drawImage(this._star(p.color), -s, -s, s * 2, s * 2);
          c.restore();
        } else {
          c.drawImage(this._glow(p.color), p.x - s, p.y - s, s * 2, s * 2);
        }
      }
      c.restore();

      c.save();
      for (const p of this.particles) {
        if (p.sprite !== 'paper') continue;
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot);
        c.scale(1, Math.cos(p.rot * 1.7));
        c.globalAlpha = Math.min(1, (p.life / p.max) * 3);
        c.fillStyle = p.color;
        c.fillRect(-p.size, -p.size * 0.55, p.size * 2, p.size * 1.1);
        c.restore();
      }
      c.textAlign = 'center';
      c.font = `900 20px ${FONT}`;
      c.lineJoin = 'round';
      c.lineWidth = 4;
      for (const f of this.floatTexts) {
        c.globalAlpha = Math.min(1, (f.life / f.max) * 1.8);
        c.strokeStyle = 'rgba(20,16,52,0.7)';
        c.strokeText(f.text, f.x, f.y);
        c.fillStyle = '#ffe58a';
        c.fillText(f.text, f.x, f.y);
      }
      c.restore();
    }

    _keys(c, W, H, laneW, state, accent) {
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `800 15px ${FONT}`;
      for (let l = 0; l < 4; l++) {
        const cx = (l + 0.5) * laneW;
        const a = state.lanePressGlow[l];
        const y = H - 34 + a * 3;
        roundRect(c, cx - 20, y - 17, 40, 34, 10);
        c.fillStyle = 'rgba(9,11,36,0.5)';
        c.fill();
        if (a > 0.01) {
          c.globalAlpha = a;
          c.fillStyle = accent;
          c.fill();
          c.globalAlpha = 1;
        }
        c.strokeStyle = `rgba(255,255,255,${0.35 + a * 0.6})`;
        c.lineWidth = 1.3;
        c.stroke();
        c.fillStyle = a > 0.5 ? '#0b1030' : '#ffffff';
        c.fillText(state.keyLabels[l], cx, y + 1);
      }
    }

    _judgement(c, W, H, state, accent) {
      const age = state.judgmentAge;
      if (!state.lastJudgment || age > 0.8) return;
      const pop = age < 0.14 ? 0.7 + 0.3 * easeOutBack(age / 0.14) : 1;
      const alpha = age > 0.5 ? 1 - (age - 0.5) / 0.3 : 1;
      c.save();
      c.globalAlpha = alpha;
      c.translate(W / 2, H * 0.235);
      const s = this._judgeText(state.lastJudgment);
      c.drawImage(s, -130 * pop, -40 * pop, 260 * pop, 80 * pop);
      if (state.combo >= 3) {
        const k = 1 + this.comboPop * 0.16;
        c.translate(0, 46);
        c.scale(k, k);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.lineJoin = 'round';
        c.font = `900 ${state.combo >= 100 ? 44 : 38}px ${FONT}`;
        c.lineWidth = 6;
        c.strokeStyle = 'rgba(16,14,46,0.75)';
        c.strokeText(state.combo, 0, 0);
        c.fillStyle = state.combo >= 50 ? accent : '#ffffff';
        c.fillText(state.combo, 0, 0);
      }
      c.restore();
    }

    _startHint(c, W, H, now) {
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `700 15px "Noto Sans KR", ${FONT}`;
      const text = window.MT.t('start_hint');
      const w = c.measureText(text).width + 34;
      const y = H * 0.87;
      c.globalAlpha = 0.8 + 0.2 * Math.sin(now * 4);
      roundRect(c, W / 2 - w / 2, y - 18, w, 36, 18);
      c.fillStyle = 'rgba(9,11,36,0.62)';
      c.fill();
      c.fillStyle = '#ffffff';
      c.fillText(text, W / 2, y + 1);
      c.globalAlpha = 1;
    }

    _banner(c, W, H) {
      const b = this.banner;
      const inP = clamp01(b.t / 0.24);
      const outP = clamp01((b.t - b.dur + 0.32) / 0.32);
      const y = H * 0.42;
      const h = 92 * easeOutBack(inP) * (1 - outP);
      c.save();
      c.globalAlpha = 1 - outP;
      const g = c.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, 'rgba(12,8,40,0.1)');
      g.addColorStop(0.2, 'rgba(12,8,40,0.86)');
      g.addColorStop(0.8, 'rgba(12,8,40,0.86)');
      g.addColorStop(1, 'rgba(12,8,40,0.1)');
      c.fillStyle = g;
      c.fillRect(0, y - h / 2, W, h);
      const l = c.createLinearGradient(0, 0, W, 0);
      l.addColorStop(0, rgba(b.color, 0));
      l.addColorStop(0.5, b.color);
      l.addColorStop(1, rgba(b.color, 0));
      c.fillStyle = l;
      c.fillRect(0, y - h / 2, W, 2);
      c.fillRect(0, y + h / 2 - 2, W, 2);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const slide = (1 - easeOutBack(inP)) * 60;
      c.font = `italic 900 36px ${FONT}`;
      c.fillStyle = b.color;
      c.fillText(b.title, W / 2 - slide, y - 11);
      c.font = `700 15px ${FONT}`;
      c.fillStyle = '#ffffff';
      c.fillText(b.subtitle || '', W / 2 + slide, y + 24);
      c.restore();
    }

    _countdown(c, W, H, state) {
      const k = (state.countdownLeft % 0.72) / 0.72;
      c.fillStyle = 'rgba(7,8,30,0.45)';
      c.fillRect(0, 0, W, H);
      c.save();
      c.translate(W / 2, H * 0.45);
      const s = 0.85 + k * 0.45;
      c.scale(s, s);
      c.globalAlpha = Math.min(1, k * 2.4 + 0.15);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `900 120px ${FONT}`;
      c.lineJoin = 'round';
      c.lineWidth = 12;
      c.strokeStyle = 'rgba(16,14,46,0.8)';
      c.strokeText(state.countdownText, 0, 0);
      c.fillStyle = '#ffffff';
      c.fillText(state.countdownText, 0, 0);
      c.restore();
    }
  }

  window.MT.StageRenderer = StageRenderer;
})();
