// High-DPI Canvas 2D renderer for authentic Magic Tiles 3 visuals, animations, and VFX
window.MT = window.MT || {};

(function () {
  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    const n = parseInt(clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function lerpColor(hexA, hexB, t) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    const r = Math.round(a[0] + (b[0] - a[0]) * t);
    const g = Math.round(a[1] + (b[1] - a[1]) * t);
    const bl = Math.round(a[2] + (b[2] - a[2]) * t);
    return `rgb(${r},${g},${bl})`;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  class StageRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.width = 420;
      this.height = 780;
      this.dpr = 1;

      // Ambient sky bokeh & floating musical symbols
      this.bokeh = [];
      for (let i = 0; i < 20; i++) {
        this.bokeh.push({
          x: Math.random(),
          y: Math.random(),
          r: 14 + Math.random() * 44,
          vy: 0.012 + Math.random() * 0.025,
          phase: Math.random() * Math.PI * 2,
          colorIdx: i % 3,
          isNote: i % 5 === 0
        });
      }

      // Live VFX pools
      this.particles = [];
      this.ripples = [];
      this.floatTexts = [];
      this.banner = null;
      this.screenFlash = 0;
      this.crownBlend = 0;
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.width = Math.max(280, Math.floor(rect.width));
      this.height = Math.max(460, Math.floor(rect.height));
      this.dpr = Math.min(2.5, window.devicePixelRatio || 1);
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    resetVfx() {
      this.particles = [];
      this.ripples = [];
      this.floatTexts = [];
      this.banner = null;
      this.screenFlash = 0;
      this.crownBlend = 0;
    }

    spawnHitBurst(lane, y, judgment, accentColor) {
      const laneW = this.width / 4;
      const cx = (lane + 0.5) * laneW;
      const color =
        judgment === 'PERFECT' ? '#ffd447' :
        judgment === 'GREAT' ? '#4ef2b8' :
        accentColor || '#66e0ff';

      // Expanding glossy hit ripple ring
      this.ripples.push({
        x: cx,
        y,
        r: laneW * 0.16,
        maxR: laneW * (judgment === 'PERFECT' ? 0.92 : 0.72),
        alpha: 0.9,
        color
      });

      // Second outer ring on PERFECT
      if (judgment === 'PERFECT') {
        this.ripples.push({
          x: cx,
          y,
          r: laneW * 0.08,
          maxR: laneW * 1.15,
          alpha: 0.65,
          color: '#ffffff'
        });
      }

      const count = judgment === 'PERFECT' ? 14 : 8;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const speed = 75 + Math.random() * 165;
        this.particles.push({
          x: cx + (Math.random() - 0.5) * laneW * 0.35,
          y: y + (Math.random() - 0.5) * 14,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 40,
          size: 2.5 + Math.random() * 4,
          alpha: 1,
          life: 0.45 + Math.random() * 0.28,
          maxLife: 0.73,
          color: i % 3 === 0 ? '#ffffff' : color,
          star: judgment === 'PERFECT' && i % 4 === 0
        });
      }
    }

    spawnHoldSparkle(lane, y, color) {
      const laneW = this.width / 4;
      const cx = (lane + 0.5) * laneW;
      this.particles.push({
        x: cx + (Math.random() - 0.5) * laneW * 0.42,
        y: y + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 45,
        vy: -70 - Math.random() * 90,
        size: 2 + Math.random() * 3,
        alpha: 0.95,
        life: 0.38 + Math.random() * 0.2,
        maxLife: 0.58,
        color: Math.random() < 0.35 ? '#ffffff' : color,
        star: false
      });
    }

    spawnMilestoneConfetti(isCrown) {
      this.screenFlash = 0.38;
      const colors = isCrown
        ? ['#ffd447', '#ff9f1c', '#ff4d9e', '#ffffff']
        : ['#ffd447', '#48e5ff', '#c084fc', '#ffffff'];
      for (let i = 0; i < 34; i++) {
        this.particles.push({
          x: this.width * (0.15 + Math.random() * 0.7),
          y: this.height * 0.14 + Math.random() * 40,
          vx: (Math.random() - 0.5) * 260,
          vy: -120 + Math.random() * 210,
          size: 3.5 + Math.random() * 4.5,
          alpha: 1,
          life: 0.95 + Math.random() * 0.5,
          maxLife: 1.45,
          color: colors[i % colors.length],
          star: i % 3 === 0,
          gravity: 240
        });
      }
    }

    spawnFloatingBonus(lane, y, text) {
      const laneW = this.width / 4;
      this.floatTexts.push({
        x: (lane + 0.5) * laneW,
        y,
        text,
        life: 0.52,
        maxLife: 0.52
      });
    }

    showBanner(title, subtitle, color = '#ffd447') {
      this.banner = {
        title,
        subtitle,
        color,
        life: 1.65,
        maxLife: 1.65
      };
    }

    updateVfx(dt, isCrownMode) {
      const targetBlend = isCrownMode ? 1 : 0;
      this.crownBlend += (targetBlend - this.crownBlend) * Math.min(1, dt * 2.4);

      if (this.screenFlash > 0) {
        this.screenFlash = Math.max(0, this.screenFlash - dt * 1.4);
      }

      for (const b of this.bokeh) {
        b.y -= b.vy * dt * (isCrownMode ? 1.8 : 1);
        b.phase += dt * 1.2;
        if (b.y < -0.1) {
          b.y = 1.1;
          b.x = Math.random();
        }
      }

      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const rp = this.ripples[i];
        rp.r += (rp.maxR - rp.r) * Math.min(1, dt * 10);
        rp.alpha -= dt * 2.6;
        if (rp.alpha <= 0.01) this.ripples.splice(i, 1);
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.gravity) p.vy += p.gravity * dt;
        p.alpha = Math.max(0, p.life / p.maxLife);
      }

      for (let i = this.floatTexts.length - 1; i >= 0; i--) {
        const ft = this.floatTexts[i];
        ft.life -= dt;
        ft.y -= 48 * dt;
        if (ft.life <= 0) this.floatTexts.splice(i, 1);
      }

      if (this.banner) {
        this.banner.life -= dt;
        if (this.banner.life <= 0) this.banner = null;
      }
    }

    render(state) {
      const ctx = this.ctx;
      const W = this.width;
      const H = this.height;
      const laneW = W / 4;
      const judgeY = state.judgeY;
      const theme = state.theme;
      const tileStyle = state.tileStyle;
      const now = state.visualTime;

      // 1. Dynamic Sky Gradient (smooth transition into Crown Mode dark galaxy!)
      const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
      skyGrad.addColorStop(0, lerpColor(theme.sky[0], theme.crownSky[0], this.crownBlend));
      skyGrad.addColorStop(0.52, lerpColor(theme.sky[1], theme.crownSky[1], this.crownBlend));
      skyGrad.addColorStop(1, lerpColor(theme.sky[2], theme.crownSky[2], this.crownBlend));
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);

      // Subtle animated aurora waves
      ctx.save();
      const waveAlpha = 0.08 + this.crownBlend * 0.1;
      for (let w = 0; w < 2; w++) {
        ctx.beginPath();
        const baseY = H * (0.3 + w * 0.25);
        ctx.moveTo(0, baseY);
        for (let x = 0; x <= W; x += 32) {
          const y = baseY + Math.sin(x * 0.012 + now * (0.8 + w * 0.35) + w * 2) * 28;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(W, H);
        ctx.lineTo(0, H);
        ctx.closePath();
        ctx.fillStyle = w === 0 ? `rgba(255,255,255,${waveAlpha})` : `rgba(120,220,255,${waveAlpha * 0.85})`;
        ctx.fill();
      }
      ctx.restore();

      // 2. Ambient bokeh & floating music notes
      ctx.save();
      for (const b of this.bokeh) {
        const bx = b.x * W + Math.sin(b.phase) * 12;
        const by = b.y * H;
        if (b.isNote) {
          ctx.font = `700 ${Math.round(b.r * 0.72)}px Outfit, sans-serif`;
          ctx.fillStyle = this.crownBlend > 0.5 ? 'rgba(255,220,140,0.16)' : 'rgba(255,255,255,0.18)';
          ctx.fillText(b.colorIdx === 0 ? '♪' : '♫', bx, by);
        } else {
          ctx.beginPath();
          ctx.arc(bx, by, b.r, 0, Math.PI * 2);
          ctx.fillStyle = theme.bokeh[b.colorIdx];
          ctx.fill();
        }
      }
      ctx.restore();

      // 3. Fever edge glow when combo >= 20
      if (state.combo >= 20) {
        const feverStrength = Math.min(0.42, (state.combo - 18) * 0.012) * (0.82 + 0.18 * Math.sin(now * 6));
        const leftGlow = ctx.createLinearGradient(0, 0, 38, 0);
        leftGlow.addColorStop(0, `rgba(72, 229, 255, ${feverStrength})`);
        leftGlow.addColorStop(1, 'rgba(72, 229, 255, 0)');
        ctx.fillStyle = leftGlow;
        ctx.fillRect(0, 0, 38, H);

        const rightGlow = ctx.createLinearGradient(W, 0, W - 38, 0);
        rightGlow.addColorStop(0, `rgba(255, 92, 200, ${feverStrength})`);
        rightGlow.addColorStop(1, 'rgba(255, 92, 200, 0)');
        ctx.fillStyle = rightGlow;
        ctx.fillRect(W - 38, 0, 38, H);
      }

      // 4. Pressed lane luminous upward beams
      for (let l = 0; l < 4; l++) {
        const pressAlpha = state.lanePressGlow[l];
        if (pressAlpha > 0.01) {
          const lx = l * laneW;
          const beam = ctx.createLinearGradient(0, H, 0, H * 0.25);
          beam.addColorStop(0, `rgba(72, 229, 255, ${0.34 * pressAlpha})`);
          beam.addColorStop(0.55, `rgba(140, 120, 255, ${0.16 * pressAlpha})`);
          beam.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = beam;
          ctx.fillRect(lx, 0, laneW, H);
        }
      }

      // 5. Crisp 4-Lane vertical divider lines
      ctx.save();
      ctx.strokeStyle = this.crownBlend > 0.5 ? 'rgba(255,255,255,0.22)' : theme.laneLine;
      ctx.lineWidth = 1;
      for (let l = 1; l < 4; l++) {
        const x = Math.round(l * laneW) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      ctx.restore();

      // 6. Subtle Judgment Zone Guide Line (Magic Tiles sweet spot!)
      ctx.save();
      const jBand = ctx.createLinearGradient(0, judgeY - 18, 0, judgeY + 18);
      jBand.addColorStop(0, 'rgba(255,255,255,0)');
      jBand.addColorStop(0.5, this.crownBlend > 0.5 ? 'rgba(255,212,71,0.18)' : 'rgba(255,255,255,0.24)');
      jBand.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = jBand;
      ctx.fillRect(0, judgeY - 18, W, 36);

      ctx.strokeStyle = this.crownBlend > 0.5 ? 'rgba(255,220,115,0.55)' : 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, judgeY);
      ctx.lineTo(W, judgeY);
      ctx.stroke();

      // Subtle anchor dots at each lane center on the judgment line
      for (let l = 0; l < 4; l++) {
        const cx = (l + 0.5) * laneW;
        const active = state.lanePressGlow[l] > 0.25;
        ctx.beginPath();
        ctx.arc(cx, judgeY, active ? 6 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = active ? '#ffffff' : 'rgba(255,255,255,0.45)';
        ctx.fill();
      }
      ctx.restore();

      // 7. Double-tile subtle horizontal connector glow (helps player read simultaneous chords effortlessly!)
      const visibleTiles = state.visibleTiles;
      const doubleMap = new Map();
      for (const item of visibleTiles) {
        if (item.tile.isDouble && item.tile.pairId && item.tile.state === 'pending') {
          if (!doubleMap.has(item.tile.pairId)) doubleMap.set(item.tile.pairId, []);
          doubleMap.get(item.tile.pairId).push(item);
        }
      }
      ctx.save();
      for (const pair of doubleMap.values()) {
        if (pair.length === 2) {
          const [a, b] = pair;
          const ax = (a.tile.lane + 0.5) * laneW;
          const bx = (b.tile.lane + 0.5) * laneW;
          const cy = a.bottomY - Math.min(a.h, state.tapTileH) * 0.5;
          ctx.strokeStyle = 'rgba(130, 238, 255, 0.42)';
          ctx.lineWidth = 3;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(ax, cy);
          ctx.lineTo(bx, cy);
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
      ctx.restore();

      // 8. Draw Tiles!
      for (const item of visibleTiles) {
        this._drawTile(ctx, item, laneW, tileStyle, theme, state, now);
      }

      // 9. Wrong-tap Red Error Tile (when tapping empty lane!)
      if (state.errorTile) {
        const et = state.errorTile;
        const blink = Math.floor(et.elapsed * 12) % 2 === 0;
        const pad = 3;
        const x = et.lane * laneW + pad;
        const w = laneW - pad * 2;
        const h = state.tapTileH;
        const y = et.y - h * 0.5;

        ctx.save();
        roundRectPath(ctx, x, y, w, h, 10);
        ctx.fillStyle = blink ? 'rgba(255, 42, 85, 0.92)' : 'rgba(255, 42, 85, 0.28)';
        ctx.fill();
        ctx.strokeStyle = '#ff9bb0';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      // 10. Ripples & Particles
      ctx.save();
      for (const rp of this.ripples) {
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = rp.color;
        ctx.globalAlpha = Math.max(0, rp.alpha);
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      for (const p of this.particles) {
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        if (p.star) {
          this._drawMiniStar(ctx, p.x, p.y, p.size * 1.45);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // 11. Floating hold +1 ticks
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '800 15px Outfit, sans-serif';
      for (const ft of this.floatTexts) {
        ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
        ctx.fillStyle = '#ffe885';
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.restore();

      // 12. Keyboard Lane Key Labels at Bottom
      if (state.showKeyHints) {
        const labels = state.keyLabels || ['D', 'F', 'J', 'K'];
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let l = 0; l < 4; l++) {
          const cx = (l + 0.5) * laneW;
          const cy = H - 28;
          const pressed = state.lanePressGlow[l] > 0.35;
          roundRectPath(ctx, cx - 18, cy - 15, 36, 30, 9);
          ctx.fillStyle = pressed ? 'rgba(72, 229, 255, 0.85)' : 'rgba(11, 18, 44, 0.42)';
          ctx.fill();
          ctx.strokeStyle = pressed ? '#ffffff' : 'rgba(255, 255, 255, 0.28)';
          ctx.lineWidth = 1.2;
          ctx.stroke();

          ctx.font = '800 14px Outfit, sans-serif';
          ctx.fillStyle = pressed ? '#091026' : 'rgba(255, 255, 255, 0.86)';
          ctx.fillText(labels[l], cx, cy + 0.5);
        }
        ctx.restore();
      }

      // 13. Central Judgment & Combo Pop Display (Magic Tiles 3 signature floating text!)
      if (state.lastJudgment && state.judgmentAge < 0.72) {
        const age = state.judgmentAge;
        const popScale = age < 0.09 ? 0.75 + (age / 0.09) * 0.4 : 1.15 - Math.min(0.15, (age - 0.09) * 0.45);
        const alpha = age > 0.48 ? Math.max(0, 1 - (age - 0.48) / 0.24) : 1;
        const jY = H * 0.31 - age * 14;

        ctx.save();
        ctx.translate(W / 2, jY);
        ctx.scale(popScale, popScale);
        ctx.globalAlpha = alpha;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Judgment label
        const jText = state.lastJudgment;
        ctx.font = '900 30px Outfit, sans-serif';
        ctx.shadowColor =
          jText === 'PERFECT' ? 'rgba(255, 212, 71, 0.75)' :
          jText === 'GREAT' ? 'rgba(78, 242, 184, 0.75)' :
          'rgba(102, 224, 255, 0.7)';
        ctx.shadowBlur = 16;

        const jGrad = ctx.createLinearGradient(0, -16, 0, 16);
        if (jText === 'PERFECT') {
          jGrad.addColorStop(0, '#fff7c2');
          jGrad.addColorStop(0.55, '#ffd447');
          jGrad.addColorStop(1, '#ff8e3c');
        } else if (jText === 'GREAT') {
          jGrad.addColorStop(0, '#d6ffef');
          jGrad.addColorStop(1, '#2ee8a5');
        } else {
          jGrad.addColorStop(0, '#e0f7ff');
          jGrad.addColorStop(1, '#5bc8ff');
        }
        ctx.fillStyle = jGrad;
        ctx.fillText(jText, 0, 0);

        // Combo sub-badge ("x24")
        if (state.combo >= 2) {
          ctx.shadowBlur = 10;
          ctx.font = '900 22px Outfit, sans-serif';
          ctx.fillStyle = '#ffffff';
          ctx.fillText(`x${state.combo}`, 0, 30);
        }
        ctx.restore();
      }

      // 14. Waiting-for-START instructional prompt
      if (state.phase === 'waiting_start') {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.font = '700 13px "Noto Sans KR", Outfit, sans-serif';
        const hintAlpha = 0.65 + 0.35 * Math.sin(now * 4.2);
        ctx.fillStyle = `rgba(255, 255, 255, ${hintAlpha})`;
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = 8;
        ctx.fillText(window.MT.t('start_hint'), W / 2, H - 62);
        ctx.restore();
      }

      // 15. Speed-Up / Crown Mode celebratory banner
      if (this.banner) {
        const b = this.banner;
        const p = 1 - b.life / b.maxLife;
        const alpha = p < 0.15 ? p / 0.15 : p > 0.78 ? Math.max(0, (1 - p) / 0.22) : 1;
        const scale = p < 0.18 ? 0.8 + (p / 0.18) * 0.24 : 1.0;

        ctx.save();
        ctx.translate(W / 2, H * 0.44);
        ctx.scale(scale, scale);
        ctx.globalAlpha = alpha;

        // Pill ribbon
        roundRectPath(ctx, -135, -34, 270, 68, 22);
        ctx.fillStyle = 'rgba(11, 16, 42, 0.78)';
        ctx.fill();
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 22px Outfit, "Noto Sans KR", sans-serif';
        ctx.fillStyle = b.color;
        ctx.fillText(b.title, 0, -8);

        if (b.subtitle) {
          ctx.font = '700 12px Outfit, "Noto Sans KR", sans-serif';
          ctx.fillStyle = '#ffffff';
          ctx.fillText(b.subtitle, 0, 15);
        }
        ctx.restore();
      }

      // 16. 3-2-1 Resume / Revive Countdown Overlay
      if (state.phase === 'countdown' && state.countdownText) {
        ctx.save();
        ctx.fillStyle = 'rgba(8, 12, 32, 0.36)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 84px Outfit, sans-serif';
        ctx.shadowColor = 'rgba(72, 229, 255, 0.85)';
        ctx.shadowBlur = 24;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(state.countdownText, W / 2, H * 0.46);
        ctx.restore();
      }

      // 17. Star / Crown milestone bright screen flash
      if (this.screenFlash > 0.01) {
        ctx.fillStyle = `rgba(255, 245, 200, ${this.screenFlash * 0.35})`;
        ctx.fillRect(0, 0, W, H);
      }
    }

    _drawTile(ctx, item, laneW, style, theme, state, now) {
      const { tile, topY, bottomY, h } = item;
      const pad = 3.5;
      const x = tile.lane * laneW + pad;
      const w = laneW - pad * 2;
      const r = 10;

      // Special START tile styling (first tile when waiting_start)
      if (tile.isStartTile && tile.state === 'pending') {
        ctx.save();
        const grad = ctx.createLinearGradient(x, topY, x, bottomY);
        grad.addColorStop(0, '#4be9ff');
        grad.addColorStop(0.55, '#2b8cff');
        grad.addColorStop(1, '#1a54d6');
        roundRectPath(ctx, x, topY, w, h, r);
        ctx.shadowColor = 'rgba(72, 229, 255, 0.72)';
        ctx.shadowBlur = 20;
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Pulsing touch ring inside START tile
        const pulse = (now * 1.35) % 1;
        ctx.beginPath();
        ctx.arc(x + w / 2, topY + h * 0.52, 16 + pulse * 26, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - pulse) * 0.75})`;
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 20px Outfit, sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(window.MT.t('start_tile_text'), x + w / 2, topY + h * 0.52);
        ctx.restore();
        return;
      }

      // Missed tile blinking crimson red!
      if (tile.state === 'missed') {
        const blink = Math.floor(state.failElapsed * 12) % 2 === 0;
        ctx.save();
        roundRectPath(ctx, x, topY, w, h, r);
        ctx.fillStyle = blink ? '#ff2a55' : 'rgba(255, 42, 85, 0.28)';
        ctx.fill();
        ctx.strokeStyle = '#ff9cb1';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
        return;
      }

      // Tapped short tile (glassy Magic Tiles translucent fade-out!)
      if (tile.state === 'hit' && !tile.isHold) {
        const elapsed = state.visualTime - tile.hitVisualTime;
        const alpha = Math.max(0, 1 - elapsed / 0.24);
        if (alpha <= 0.01) return;
        ctx.save();
        ctx.globalAlpha = alpha;
        roundRectPath(ctx, x, topY, w, h, r);
        ctx.fillStyle = style.hitTint;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
        return;
      }

      // HOLD TILE (Slider / Long Sustain Bar)
      if (tile.isHold) {
        ctx.save();
        const isDone = tile.state === 'hit';
        const doneFade = isDone ? Math.max(0, 1 - (state.visualTime - tile.hitVisualTime) / 0.3) : 1;
        if (doneFade <= 0.01) {
          ctx.restore();
          return;
        }
        ctx.globalAlpha = doneFade;

        // Base glossy dark sapphire/indigo body
        const bg = ctx.createLinearGradient(x, topY, x, bottomY);
        bg.addColorStop(0, style.holdTop);
        bg.addColorStop(1, style.holdBot);
        roundRectPath(ctx, x, topY, w, h, r);
        ctx.fillStyle = bg;
        ctx.fill();

        // Subtle side specular gloss
        const shine = ctx.createLinearGradient(x, 0, x + w * 0.45, 0);
        shine.addColorStop(0, 'rgba(255,255,255,0.16)');
        shine.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = shine;
        ctx.fill();

        // Center luminous rail spine
        const cx = x + w / 2;
        ctx.strokeStyle = 'rgba(180, 235, 255, 0.34)';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, bottomY - 24);
        ctx.lineTo(cx, topY + 20);
        ctx.stroke();

        // Rising liquid neon fill while held or completed!
        const fillRatio = Math.max(0, Math.min(1, tile.holdProgress || 0));
        if (fillRatio > 0.01) {
          const fillH = h * fillRatio;
          const fillTop = bottomY - fillH;
          ctx.save();
          roundRectPath(ctx, x, topY, w, h, r);
          ctx.clip();

          const fillGrad = ctx.createLinearGradient(x, bottomY, x, topY);
          fillGrad.addColorStop(0, style.holdFillA);
          fillGrad.addColorStop(0.6, style.holdFillB);
          fillGrad.addColorStop(1, '#ffd447');
          ctx.fillStyle = fillGrad;
          ctx.fillRect(x, fillTop, w, fillH);

          // Bright contact glow edge at the top of the rising fill
          const tipGlow = ctx.createLinearGradient(0, fillTop - 16, 0, fillTop + 16);
          tipGlow.addColorStop(0, 'rgba(255,255,255,0)');
          tipGlow.addColorStop(0.5, 'rgba(255,255,255,0.88)');
          tipGlow.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = tipGlow;
          ctx.fillRect(x, fillTop - 16, w, 32);
          ctx.restore();
        }

        // Bottom circular hold anchor button
        const anchorY = bottomY - Math.min(26, h * 0.25);
        ctx.beginPath();
        ctx.arc(cx, anchorY, 11, 0, Math.PI * 2);
        ctx.fillStyle = tile.state === 'holding' ? '#ffffff' : 'rgba(110, 235, 255, 0.92)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, anchorY, 16, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Top glowing cap dot
        ctx.beginPath();
        ctx.arc(cx, topY + 14, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = fillRatio >= 0.96 ? '#ffd447' : 'rgba(255, 255, 255, 0.65)';
        ctx.fill();

        // Crisp outer border
        roundRectPath(ctx, x, topY, w, h, r);
        ctx.strokeStyle = tile.state === 'holding' ? '#ffffff' : style.tapBorder;
        ctx.lineWidth = tile.state === 'holding' ? 2.2 : 1.3;
        ctx.stroke();
        ctx.restore();
        return;
      }

      // STANDARD GLOSSY BLACK TAP TILE (Iconic Magic Tiles 3 Look!)
      ctx.save();
      const grad = ctx.createLinearGradient(x, topY, x, bottomY);
      grad.addColorStop(0, style.tapTop);
      grad.addColorStop(1, style.tapBot);

      roundRectPath(ctx, x, topY, w, h, r);
      ctx.shadowColor = 'rgba(6, 10, 28, 0.38)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;

      // Upper glass reflection bevel
      ctx.save();
      roundRectPath(ctx, x + 2, topY + 2, w - 4, h * 0.38, r - 2);
      const gloss = ctx.createLinearGradient(0, topY, 0, topY + h * 0.42);
      gloss.addColorStop(0, 'rgba(255, 255, 255, 0.19)');
      gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = gloss;
      ctx.fill();
      ctx.restore();

      // Subtle glowing accent bar near bottom (extra luminous on double-chord tiles!)
      const barColor = tile.isDouble ? theme.accent : 'rgba(255, 255, 255, 0.28)';
      roundRectPath(ctx, x + w * 0.2, bottomY - 12, w * 0.6, 3.5, 2);
      ctx.fillStyle = barColor;
      ctx.fill();

      // Outer border
      roundRectPath(ctx, x, topY, w, h, r);
      ctx.strokeStyle = tile.isDouble ? theme.accent : style.tapBorder;
      ctx.lineWidth = tile.isDouble ? 1.8 : 1.1;
      ctx.stroke();
      ctx.restore();
    }

    _drawMiniStar(ctx, x, y, r) {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a1 = (i * 4 * Math.PI) / 5 - Math.PI / 2;
        const px = x + Math.cos(a1) * r;
        const py = y + Math.sin(a1) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  window.MT.StageRenderer = StageRenderer;
})();
