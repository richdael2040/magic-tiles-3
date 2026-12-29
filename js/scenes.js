// Stage scenery: every theme is painted once into an offscreen canvas (plus a night-time
// crown version), so the game loop only has to blit it.
window.MT = window.MT || {};

(function () {
  const TAU = Math.PI * 2;

  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  function glow(c, x, y, r, color, a) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(color, a));
    g.addColorStop(0.35, rgba(color, a * 0.45));
    g.addColorStop(1, rgba(color, 0));
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function vertical(c, y0, y1, stops) {
    const g = c.createLinearGradient(0, y0, 0, y1);
    stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
    return g;
  }

  // Midpoint displacement: a natural ridge line as a list of heights
  function ridgeLine(rand, rough, detail = 6) {
    let pts = [rand(), rand() * 0.6 + 0.2, rand()];
    let amp = 0.5;
    for (let d = 0; d < detail; d++) {
      const next = [];
      for (let i = 0; i < pts.length - 1; i++) {
        next.push(pts[i], (pts[i] + pts[i + 1]) / 2 + (rand() - 0.5) * amp);
      }
      next.push(pts[pts.length - 1]);
      pts = next;
      amp *= rough;
    }
    return pts;
  }

  function hills(c, W, H, rand, { y, amp, rough, top, bottom, light }) {
    const pts = ridgeLine(rand, rough);
    const px = (i) => (i / (pts.length - 1)) * W;
    const py = (i) => y * H - pts[i] * amp * H;
    c.beginPath();
    c.moveTo(0, H);
    pts.forEach((_, i) => c.lineTo(px(i), py(i)));
    c.lineTo(W, H);
    c.closePath();
    c.fillStyle = vertical(c, (y - amp) * H, Math.min(H, (y + 0.2) * H), [top, bottom]);
    c.fill();
    if (!light) return;
    // Rim light along the crest
    c.beginPath();
    pts.forEach((_, i) => c.lineTo(px(i), py(i) + 0.8));
    c.strokeStyle = light;
    c.lineWidth = 1.6;
    c.stroke();
  }

  function stars(c, W, H, rand, count, maxY, color = '#ffffff') {
    for (let i = 0; i < count; i++) {
      const y = Math.pow(rand(), 1.4) * maxY * H;
      const r = 0.4 + Math.pow(rand(), 5) * 1.7;
      c.fillStyle = rgba(color, 0.25 + rand() * 0.65);
      c.beginPath();
      c.arc(rand() * W, y, r, 0, TAU);
      c.fill();
    }
  }

  function cloud(c, x, y, w, color, a) {
    c.fillStyle = rgba(color, a);
    c.beginPath();
    c.moveTo(x - w / 2, y);
    c.bezierCurveTo(x - w * 0.42, y - w * 0.1, x - w * 0.26, y - w * 0.12, x - w * 0.2, y - w * 0.1);
    c.bezierCurveTo(x - w * 0.12, y - w * 0.24, x + w * 0.1, y - w * 0.23, x + w * 0.14, y - w * 0.11);
    c.bezierCurveTo(x + w * 0.24, y - w * 0.16, x + w * 0.38, y - w * 0.1, x + w / 2, y);
    c.closePath();
    c.fill();
  }

  // ---------- Theme painters ----------
  function peaks(c, W, H, p, rand) {
    stars(c, W, H, rand, 110, 0.5);
    // Aurora curtains: many thin vertical strokes along a wave
    c.save();
    c.globalCompositeOperation = 'lighter';
    p.ribbons.forEach((color, k) => {
      const base = H * (0.2 + k * 0.1);
      for (let x = -4; x < W + 4; x += 3) {
        const wave = Math.sin(x * 0.011 + k * 2.1) * 46 + Math.sin(x * 0.031 + k) * 14;
        const h = H * (0.17 + 0.07 * Math.sin(x * 0.05 + k * 3) + rand() * 0.025);
        const y = base + wave;
        const g = c.createLinearGradient(0, y - h, 0, y + 16);
        const a = p.ribbonAlpha * (0.6 + 0.4 * Math.sin(x * 0.018 + k * 1.7));
        g.addColorStop(0, rgba(color, 0));
        g.addColorStop(0.75, rgba(color, a));
        g.addColorStop(1, rgba(color, 0));
        c.fillStyle = g;
        c.fillRect(x, y - h, 3.4, h + 16);
      }
    });
    c.restore();
    glow(c, W * 0.5, H * 0.72, W * 0.9, p.mist, 0.5);
    hills(c, W, H, rand, { y: 0.79, amp: 0.2, rough: 0.52, top: p.ridge[0], bottom: p.ridge[1], light: 'rgba(255,255,255,0.3)' });
    glow(c, W * 0.3, H * 0.84, W * 0.8, p.mist, 0.3);
    hills(c, W, H, rand, { y: 0.89, amp: 0.13, rough: 0.5, top: p.ridge[1], bottom: p.ridge[2], light: 'rgba(255,255,255,0.13)' });
    hills(c, W, H, rand, { y: 1.0, amp: 0.1, rough: 0.46, top: p.ridge[2], bottom: p.ridge[3] });
  }

  function sea(c, W, H, p, rand) {
    stars(c, W, H, rand, 60, 0.3);
    const sy = H * 0.56;
    const sx = W * 0.5;
    glow(c, sx, sy, W * 1.1, p.sun, 0.55);
    c.fillStyle = vertical(c, sy - W * 0.24, sy + W * 0.24, [p.sunTop, p.sun]);
    c.beginPath();
    c.arc(sx, sy, W * 0.23, 0, TAU);
    c.fill();
    for (let i = 0; i < 9; i++) {
      cloud(c, rand() * W, H * (0.2 + i * 0.045), W * (0.35 + rand() * 0.5), p.cloud[i % p.cloud.length], 0.22 + rand() * 0.22);
    }
    const hz = H * 0.66;
    c.fillStyle = vertical(c, hz, H, p.water);
    c.fillRect(0, hz, W, H - hz);
    c.fillStyle = rgba(p.sunTop, 0.6);
    c.fillRect(0, hz, W, 1.2);
    // Sun glitter widens towards the viewer
    for (let i = 0; i < 150; i++) {
      const t = Math.pow(rand(), 1.3);
      const y = hz + 3 + t * (H - hz);
      const spread = W * (0.09 + t * 0.34);
      const w = 6 + rand() * 34 * (0.4 + t);
      c.fillStyle = rgba(p.sunTop, (0.55 - t * 0.36) * (0.4 + rand() * 0.6));
      c.fillRect(sx + (rand() - 0.5) * 2 * spread * rand() - w / 2, y, w, 0.9 + t * 1.9);
    }
    // Headland with its reflection
    const cape = (dir, k) => {
      c.beginPath();
      c.moveTo(-2, hz);
      c.lineTo(-2, hz - dir * H * 0.052 * k);
      c.bezierCurveTo(W * 0.1, hz - dir * H * 0.06 * k, W * 0.16, hz - dir * H * 0.03 * k, W * 0.24, hz - dir * H * 0.022 * k);
      c.quadraticCurveTo(W * 0.31, hz - dir * H * 0.012 * k, W * 0.36, hz);
      c.closePath();
      c.fill();
    };
    c.fillStyle = p.isle;
    cape(1, 1);
    c.globalAlpha = 0.35;
    cape(-1, 0.8);
    c.globalAlpha = 1;
  }

  function city(c, W, H, p, rand) {
    stars(c, W, H, rand, 90, 0.42);
    glow(c, W * 0.5, H * 0.62, W * 1.05, p.haze, 0.6);
    // Striped retro sun
    const sy = H * 0.49;
    const r = W * 0.27;
    c.save();
    c.beginPath();
    c.arc(W / 2, sy, r, 0, TAU);
    c.clip();
    c.fillStyle = vertical(c, sy - r, sy + r, p.sun);
    for (let y = sy - r, gap = 0; y < sy + r; ) {
      const k = (y - (sy - r)) / (2 * r);
      gap = Math.max(0, (k - 0.42) * 11);
      const h = 13;
      c.fillRect(0, y, W, h - gap);
      y += h;
    }
    c.restore();
    const base = H * 0.72;
    [[0.15, 0.62, 26], [0.11, 1, 34]].forEach(([maxH, a, step], layer) => {
      let x = -10;
      while (x < W) {
        const w = step * (0.5 + rand() * 0.8);
        const mid = 1 - Math.abs(x / W - 0.5) * 0.7;
        const h = H * maxH * (0.3 + rand() * 0.9) * mid + H * 0.02;
        c.fillStyle = layer ? p.near : p.far;
        c.fillRect(x, base - h, w, h + 2);
        if (rand() < 0.25) c.fillRect(x + w / 2 - 0.8, base - h - 14, 1.6, 14);
        c.fillStyle = rgba(p.windows[Math.floor(rand() * p.windows.length)], 0.3 + a * 0.45);
        for (let wy = base - h + 5; wy < base - 5; wy += 6) {
          for (let wx = x + 4; wx < x + w - 4; wx += 5) if (rand() < 0.36) c.fillRect(wx, wy, 2, 2.6);
        }
        x += w + 1;
      }
    });
    // Perspective grid floor
    c.fillStyle = vertical(c, base, H, p.floor);
    c.fillRect(0, base, W, H - base);
    c.strokeStyle = rgba(p.grid, 0.55);
    c.lineWidth = 1;
    for (let i = -14; i <= 14; i++) {
      c.beginPath();
      c.moveTo(W / 2 + i * 13, base);
      c.lineTo(W / 2 + i * 92, H);
      c.stroke();
    }
    for (let i = 0; i < 11; i++) {
      const y = base + Math.pow(i / 10, 2.1) * (H - base);
      c.globalAlpha = 0.3 + i * 0.07;
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(W, y);
      c.stroke();
    }
    c.globalAlpha = 1;
    glow(c, W / 2, base, W * 0.8, p.grid, 0.42);
  }

  function flower(c, x, y, r, rot, petal, core) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    for (let i = 0; i < 5; i++) {
      c.rotate(TAU / 5);
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(-r * 0.62, -r * 0.4, -r * 0.42, -r * 1.05, -r * 0.1, -r);
      c.lineTo(0, -r * 0.86);
      c.lineTo(r * 0.1, -r);
      c.bezierCurveTo(r * 0.42, -r * 1.05, r * 0.62, -r * 0.4, 0, 0);
      c.fillStyle = petal;
      c.fill();
    }
    c.fillStyle = core;
    c.beginPath();
    c.arc(0, 0, r * 0.2, 0, TAU);
    c.fill();
    c.restore();
  }

  function blossom(c, W, H, p, rand) {
    stars(c, W, H, rand, 40, 0.35);
    glow(c, W * 0.66, H * 0.3, W * 0.75, p.moon, 0.6);
    c.fillStyle = vertical(c, H * 0.2, H * 0.4, [p.moon, p.moonLow]);
    c.beginPath();
    c.arc(W * 0.66, H * 0.3, W * 0.2, 0, TAU);
    c.fill();
    hills(c, W, H, rand, { y: 0.8, amp: 0.1, rough: 0.34, top: p.hill[0], bottom: p.hill[1] });
    glow(c, W * 0.4, H * 0.82, W * 0.8, p.mist, 0.4);
    hills(c, W, H, rand, { y: 0.92, amp: 0.1, rough: 0.34, top: p.hill[1], bottom: p.hill[2] });
    hills(c, W, H, rand, { y: 1.02, amp: 0.07, rough: 0.36, top: p.hill[2], bottom: p.hill[3] });

    // Branches reach in from the upper corners, thick to thin, with blossom clusters
    const tips = [];
    const branch = (x, y, ang, len, w) => {
      if (len < 13) { tips.push([x, y]); return; }
      const nx = x + Math.cos(ang) * len;
      const ny = y + Math.sin(ang) * len;
      c.strokeStyle = p.bark;
      c.lineWidth = w;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo((x + nx) / 2 + (rand() - 0.5) * 12, (y + ny) / 2 + 7, nx, ny);
      c.stroke();
      if (len < 48) tips.push([nx, ny]);
      branch(nx, ny, ang + (rand() - 0.42) * 0.7, len * 0.79, w * 0.72);
      if (rand() < 0.75) branch(nx, ny, ang + (rand() < 0.5 ? -0.75 : 0.75), len * 0.58, w * 0.55);
    };
    branch(-12, H * 0.13, 0.12, W * 0.19, 9);
    branch(W + 12, H * 0.45, Math.PI + 0.2, W * 0.14, 7);
    for (const [x, y] of tips) {
      for (let i = 0; i < 4; i++) {
        flower(c, x + (rand() - 0.5) * 30, y + (rand() - 0.5) * 24, 5 + rand() * 6, rand() * TAU,
          p.petals[Math.floor(rand() * p.petals.length)], p.core);
      }
    }
  }

  function forest(c, W, H, p, rand) {
    stars(c, W, H, rand, 50, 0.3);
    glow(c, W * 0.72, H * 0.08, W * 1.1, p.light, 0.55);
    // Light shafts, painted tiny and stretched so the scaling itself blurs their edges
    const lw = 40;
    const lh = Math.round((lw * H) / W);
    const small = document.createElement('canvas');
    small.width = lw;
    small.height = lh;
    const s = small.getContext('2d');
    s.globalCompositeOperation = 'lighter';
    [[1.02, 0.09, 0.42], [0.74, 0.13, 0.34], [0.42, 0.09, 0.3], [0.14, 0.11, 0.24]].forEach(([fx, w, a]) => {
      const g = s.createLinearGradient(fx * lw, 0, (fx - 0.35) * lw, lh * 0.85);
      g.addColorStop(0, rgba(p.light, a));
      g.addColorStop(1, rgba(p.light, 0));
      s.fillStyle = g;
      s.beginPath();
      s.moveTo((fx - w * 0.4) * lw, -2);
      s.lineTo((fx + w * 0.4) * lw, -2);
      s.lineTo((fx - 0.42 + w * 1.1) * lw, lh * 0.9);
      s.lineTo((fx - 0.42 - w * 1.1) * lw, lh * 0.9);
      s.closePath();
      s.fill();
    });
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(small, 0, 0, W, H);
    c.restore();
    const pine = (x, y, h, color) => {
      c.fillStyle = color;
      c.fillRect(x - h * 0.018, y - h * 0.2, h * 0.036, h * 0.22);
      for (let k = 0; k < 6; k++) {
        const t = k / 6;
        const w = h * (0.07 + t * 0.19);
        const ty = y - h * (1 - t * 0.8);
        c.beginPath();
        c.moveTo(x, ty - h * 0.06);
        c.quadraticCurveTo(x + w * 0.35, ty + h * 0.12, x + w, ty + h * 0.2);
        c.quadraticCurveTo(x, ty + h * 0.155, x - w, ty + h * 0.2);
        c.quadraticCurveTo(x - w * 0.35, ty + h * 0.12, x, ty - h * 0.06);
        c.fill();
      }
    };
    [[0.86, 0.24, 11], [0.95, 0.3, 9], [1.06, 0.36, 6]].forEach(([y, h, n], layer) => {
      for (let i = 0; i < n; i++) {
        pine(W * ((i + 0.15 + rand() * 0.7) / n), H * (y + rand() * 0.02), H * h * (0.6 + rand() * 0.6), p.trees[layer]);
      }
      if (layer < 2) glow(c, W * (0.3 + layer * 0.4), H * (y + 0.02), W * 0.9, p.mist, 0.36);
    });
  }

  const SCENES = {
    aurora: {
      paint: peaks, drift: 'snow',
      day: { sky: ['#12296b', '#2a63b8', '#5fb0e4', '#a9e2f5'], ribbons: ['#5fffd0', '#7fb6ff', '#ff9ee8'], ribbonAlpha: 0.3, mist: '#dff6ff', ridge: ['#b9dcf0', '#6ea6d2', '#356ca8', '#16386b'] },
      crown: { sky: ['#050822', '#151a55', '#432a86', '#a04aa6'], ribbons: ['#ffd76a', '#ff7ad1', '#7c8bff'], ribbonAlpha: 0.32, mist: '#c37be0', ridge: ['#7d6bb8', '#4a3a8c', '#2a2160', '#120e34'] }
    },
    sunset: {
      paint: sea, drift: 'ember',
      day: { sky: ['#33206f', '#8a3c93', '#ea6a78', '#ffb877'], sun: '#ff9a5a', sunTop: '#fff0b8', cloud: ['#ffb7a0', '#ff8d95', '#8d4a9c'], water: ['#e0687c', '#7b3b86', '#2b1c57'], isle: '#5a2c70' },
      crown: { sky: ['#0b0620', '#3a0f4e', '#8f1d5c', '#f0643a'], sun: '#ff5a3c', sunTop: '#ffd98a', cloud: ['#c53a63', '#7a1f5e', '#40124e'], water: ['#a32a4e', '#40104a', '#12061f'], isle: '#220a30' }
    },
    neon: {
      paint: city, drift: 'spark',
      day: { sky: ['#0b0f38', '#2a1a6e', '#6a2a98', '#e0559f'], haze: '#ff5fb0', sun: ['#ffe27a', '#ff8a6b', '#ff3f9e'], far: '#3a2379', near: '#160f3d', windows: ['#7ff0ff', '#ffd27a', '#ff9ee0'], floor: ['#2c1260', '#0d0a2c'], grid: '#4fe6ff' },
      crown: { sky: ['#040414', '#1d0a3c', '#5c0f56', '#ff5a3a'], haze: '#ff7a3a', sun: ['#fff0a0', '#ffb03a', '#ff4a2a'], far: '#3c0f45', near: '#12061f', windows: ['#ffd27a', '#ff9a5a', '#fff0c0'], floor: ['#35092e', '#0a0412'], grid: '#ffc04a' }
    },
    sakura: {
      paint: blossom, drift: 'petal',
      day: { sky: ['#5b4a9e', '#b678c0', '#f3a3bd', '#ffd3cf'], moon: '#fff6e6', moonLow: '#ffdccf', mist: '#ffe6ea', hill: ['#d991b8', '#b56ba6', '#7c4a8e', '#472d66'], bark: '#4a2848', petals: ['#ffd9e6', '#ffb3cf', '#fff1f5'], core: '#e0608f' },
      crown: { sky: ['#12082e', '#3d1555', '#8c2468', '#e85c86'], moon: '#ffe9b0', moonLow: '#ffb36a', mist: '#ff8fb4', hill: ['#8a2f6e', '#5c1f5c', '#351346', '#170a28'], bark: '#1c0c24', petals: ['#ff9cc4', '#ff6fa8', '#ffd3e4'], core: '#ffd25e' }
    },
    emerald: {
      paint: forest, drift: 'firefly',
      day: { sky: ['#0a4a57', '#1b8583', '#5fc9ac', '#c2f0cf'], light: '#f4ffd2', mist: '#d2fbe6', trees: ['#3f9c8d', '#1b6266', '#0a343f'] },
      crown: { sky: ['#020f1c', '#06303f', '#0d6158', '#7fae4a'], light: '#ffe58a', mist: '#6fd6a0', trees: ['#125048', '#0a2f36', '#04141d'] }
    }
  };

  /** Paints a full scene at device resolution and returns the canvas. */
  window.MT.paintScene = function (themeId, crown, W, H, dpr) {
    const def = SCENES[themeId] || SCENES.aurora;
    const pal = crown ? def.crown : def.day;
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    const c = cv.getContext('2d');
    c.scale(dpr, dpr);
    c.fillStyle = vertical(c, 0, H * 0.86, pal.sky);
    c.fillRect(0, 0, W, H);
    def.paint(c, W, H, pal, rng(themeId.length * 7919 + 17));

    // Dark at the top for the HUD and at the bottom for the keys
    c.fillStyle = vertical(c, 0, H * 0.22, ['rgba(6,8,28,0.4)', 'rgba(6,8,28,0)']);
    c.fillRect(0, 0, W, H * 0.22);
    c.fillStyle = vertical(c, H * 0.8, H, ['rgba(6,8,28,0)', 'rgba(6,8,28,0.5)']);
    c.fillRect(0, H * 0.8, W, H * 0.2);

    // Fine grain hides gradient banding
    const n = 128;
    const grain = document.createElement('canvas');
    grain.width = grain.height = n;
    const gc = grain.getContext('2d');
    const img = gc.createImageData(n, n);
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.random() < 0.5 ? 0 : 255;
      img.data[i + 3] = Math.random() * 11;
    }
    gc.putImageData(img, 0, 0);
    c.fillStyle = c.createPattern(grain, 'repeat');
    c.fillRect(0, 0, W, H);
    return cv;
  };

  window.MT.sceneDrift = (themeId) => (SCENES[themeId] || SCENES.aurora).drift;
})();
