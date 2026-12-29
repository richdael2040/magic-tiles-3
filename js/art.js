// Cover illustrations (one SVG per song), served as data-URI images.
window.MT = window.MT || {};

(function () {
  const TAU = Math.PI * 2;
  const f1 = (n) => +n.toFixed(1);
  const times = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
  const lin = (id, a, b, attrs = 'x1="0" y1="0" x2="0" y2="1"') =>
    `<linearGradient id="${id}" ${attrs}><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const rad = (id, a, b, attrs = '') =>
    `<radialGradient id="${id}" ${attrs}><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`;
  const bg = (id = 'bg') => `<rect width="200" height="200" fill="url(#${id})"/>`;
  const stars = (n, seed, maxY = 110, color = '#fff') => times(n, (i) => {
    const x = (Math.sin(i * 127.1 + seed) * 43758.5) % 1;
    const y = (Math.sin(i * 311.7 + seed) * 24634.6) % 1;
    return `<circle cx="${f1(Math.abs(x) * 200)}" cy="${f1(Math.abs(y) * maxY)}" r="${i % 6 === 0 ? 1.4 : 0.7}" fill="${color}" opacity="${i % 3 ? 0.55 : 0.95}"/>`;
  });
  const starPath = (cx, cy, R, r, n = 5, rot = -Math.PI / 2) => {
    let d = '';
    for (let i = 0; i < n * 2; i++) {
      const a = rot + (i * Math.PI) / n;
      const q = i % 2 ? r : R;
      d += `${i ? 'L' : 'M'}${f1(cx + Math.cos(a) * q)} ${f1(cy + Math.sin(a) * q)}`;
    }
    return d + 'Z';
  };

  const ART = {
    // Violin body in close-up: four strings, like the four lanes
    canon: () => {
      const fHole = 'M0 -34c-9 -7 -17 1 -13 8 3 5 10 3 9 -2 5 6 3 17 0 27 -4 13 -6 26 3 33 9 6 17 -2 13 -9 -3 -5 -10 -3 -9 2 -5 -6 -3 -17 0 -27 4 -13 6 -26 -3 -32Z';
      return `<defs>${lin('bg', '#1a3f8f', '#0c1c4d')}${lin('w', '#f2a24a', '#8e3412', 'x1="0" y1="0" x2="1" y2="1"')}${lin('b', '#ffe0a3', '#c67a34')}</defs>${bg()}
      <path d="M44 -12C10 14 12 58 38 74c16 10 16 30 0 42C2 142 0 214 52 226h96c52 -12 50 -84 14 -110 -16 -12 -16 -32 0 -42 26 -16 28 -60 -6 -86Z" fill="#51190a"/>
      <path d="M50 -12C20 14 22 54 46 71c17 12 17 35 0 48C12 145 10 206 58 220h84c48 -14 46 -75 12 -101 -17 -13 -17 -36 0 -48 24 -17 26 -57 -4 -83Z" fill="url(#w)"/>
      <path d="M50 -12C20 14 22 54 46 71c17 12 17 35 0 48C12 145 10 206 58 220h12C34 200 36 150 62 124c18 -16 18 -44 2 -58C44 48 44 12 68 -12Z" fill="#ffd18a" opacity=".32"/>
      <g fill="#2d0c05"><path transform="translate(62 104) rotate(6)" d="${fHole}"/><path transform="translate(138 104) scale(-1 1) rotate(6)" d="${fHole}"/></g>
      <path d="M84 -10h32l5 96h-42Z" fill="#1c0f14"/><path d="M84 -10h9l-4 96h-10Z" fill="#4b3440"/>
      <path d="M70 142c4 -14 14 -20 30 -20s26 6 30 20l-9 2 -4 -7h-8l-3 6h-12l-3 -6h-8l-4 7Z" fill="url(#b)"/>
      <path d="M84 170h32l-6 44h-20Z" fill="#1c0f14"/>
      ${[90, 97, 104, 111].map((x, i) => `<path d="M${x} -10L${88 + i * 8} 124L${92 + i * 5.4} 174" stroke="${i % 2 ? '#fff' : '#ffeec2'}" stroke-width="${1.9 - i * 0.3}" fill="none"/>`).join('')}`;
    },

    // Moonlight reflected on a row of piano keys
    canon_piano: () => `<defs>${lin('bg', '#241850', '#f9a19e')}${lin('key', '#ffcdbd', '#fffdf5')}</defs>${bg()}${stars(44, 32, 105)}
      <circle cx="125" cy="62" r="41" fill="#ffdbab" opacity=".2"/><circle cx="125" cy="62" r="33" fill="#fff2c8"/>
      <path d="M0 108L45 67l45 39 20 -14 27 16 48 -44 26 30v110H0Z" fill="#5d427e"/>
      <path d="M0 96Q52 88 104 115T200 90V200H0Z" fill="#281f4b"/>
      <g transform="rotate(-11 100 146)">
        ${times(10, i => `<rect x="${i*25-25}" y="122" width="24" height="105" rx="3" fill="url(#key)"/>`)}
        ${[0,1,3,4,5,7,8].map(i => `<rect x="${i*25-6}" y="121" width="14" height="48" rx="2" fill="#231935"/>`).join('')}
        <path d="M-20 120H230" stroke="#ef817c" stroke-width="4"/>
      </g>`,

    // A pair of singing stars for the short violin duet
    friends_ending: () => `<defs>${lin('bg', '#3979df', '#85e5ef')}${lin('gold', '#fff591', '#ffa221')}${lin('pink', '#ffd1b6', '#ff6b78')}</defs>${bg()}${stars(18, 6, 68)}
      <path fill="#fff" opacity=".88" d="M0 124Q18 103 43 138Q78 130 96 166Q126 141 151 153Q166 124 200 127V200H0Z"/>
      ${['gold','pink'].map((c,i)=>`<g transform="translate(${i?139:61} ${i?112:91}) rotate(${i?13:-14})">
        <path d="${starPath(0,0,56,32)}" fill="url(#${c})" stroke="white" stroke-width="5" stroke-linejoin="round"/>
        <path d="M-13 -4v5M13 -4v5M-6 7Q0 17 6 7" stroke="#452344" stroke-width="5" stroke-linecap="round" fill="none"/>
      </g>`).join('')}
      <path d="M122 46V21l29 -6v25" fill="none" stroke="#fff" stroke-width="5"/>
      <g fill="white"><ellipse cx="117" cy="46" rx="8" ry="6"/><ellipse cx="146" cy="40" rx="8" ry="6"/></g>`,

    // A rose laid across piano keys
    fur_elise: () => `<defs>${lin('bg', '#f7a8bd', '#c4497e')}${lin('k', '#ffffff', '#e7d5e2')}${lin('r', '#ff6f8f', '#a8113f')}</defs>${bg()}
      <g transform="rotate(-14 100 100)"><rect x="-40" y="82" width="290" height="170" fill="#6b1f47" opacity=".35"/>
      ${times(9, (i) => `<rect x="${-34 + i * 31}" y="74" width="29.5" height="160" rx="4" fill="url(#k)"/>`)}
      ${[0, 1, 3, 4, 5, 7].map((i) => `<g><rect x="${-12 + i * 31}" y="70" width="17" height="84" rx="3" fill="#24101f"/><rect x="${-9.5 + i * 31}" y="70" width="4" height="74" rx="2" fill="#6d4660"/></g>`).join('')}
      <rect x="-40" y="58" width="290" height="18" fill="#3b1230"/><rect x="-40" y="73" width="290" height="3" fill="#ff5c86"/></g>
      <path d="M98 92C70 132 52 150 22 176" stroke="#2c5a3a" stroke-width="5.5" fill="none" stroke-linecap="round"/>
      <path d="M66 132c-26 -8 -36 6 -42 18 18 4 34 0 42 -18Z" fill="#3f8a55"/><path d="M58 142c4 20 18 24 32 22 -4 -16 -14 -24 -32 -22Z" fill="#2f6e44"/>
      <g transform="translate(118 68)"><path d="M-44 -2C-48 -34 -16 -46 2 -38 26 -46 50 -20 42 6 38 34 8 44 -8 38 -30 40 -44 20 -44 -2Z" fill="#8c0f38"/>
      <path d="M-40 -4C-40 -30 -14 -38 0 -32 22 -38 42 -16 35 4 30 26 6 34 -8 29 -26 30 -40 14 -40 -4Z" fill="url(#r)"/>
      <path d="M-28 -8C-26 -26 -6 -30 4 -25 20 -26 28 -8 22 4 16 18 0 20 -8 16 -20 16 -29 6 -28 -8Z" fill="#c61c4e"/>
      <path d="M-17 -8C-14 -20 2 -21 8 -15 16 -8 12 4 4 8 -4 12 -18 6 -17 -8Z" fill="#ff7f9c"/><path d="M-9 -6C-6 -13 4 -12 6 -6 7 1 -2 5 -6 1 -9 -1 -10 -3 -9 -6Z" fill="#8c0f38"/>
      <path d="M-38 6C-20 20 10 22 34 2 28 24 6 33 -8 28 -24 29 -36 18 -38 6Z" fill="#ff9db4" opacity=".55"/></g>`,

    // The sun sinking into layered haze
    faded_horizons: () => `<defs>${lin('bg', '#241a66', '#ff8f7a')}${lin('s', '#fff3c4', '#ff6d8a')}</defs>${bg()}${stars(26, 3, 60)}
      <circle cx="100" cy="96" r="72" fill="#ff9d8a" opacity=".25"/><circle cx="100" cy="96" r="50" fill="url(#s)"/>
      ${times(5, (i) => `<rect x="40" y="${98 + i * 10}" width="120" height="${2 + i * 1.5}" fill="#e56f86"/>`)}
      <path d="M0 128C30 112 52 122 78 114s52 -6 74 4 34 2 48 -4v86H0Z" fill="#a33f80"/>
      <path d="M0 146c36 -14 60 0 92 -4s64 -14 108 0v58H0Z" fill="#6a2a7c"/>
      <path d="M0 166c40 -8 72 6 112 0s60 -8 88 -2v36H0Z" fill="#341b5c"/>
      <path d="M126 72q5 -6 10 0q5 -6 10 0M146 60q4 -5 8 0q4 -5 8 0" stroke="#341b5c" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,

    twinkle: () => `<defs>${lin('bg', '#1c2f8c', '#4c9be0')}${lin('st', '#fff6b8', '#ffb01f')}${rad('g', '#fff2a0', '#fff2a000')}</defs>${bg()}${stars(40, 9, 190)}
      <circle cx="100" cy="98" r="92" fill="url(#g)" opacity=".55"/>
      <path d="M10 176C46 158 66 132 78 116" stroke="#fff" stroke-width="3" opacity=".5" stroke-linecap="round"/><path d="M24 190C58 172 80 148 92 128" stroke="#fff" stroke-width="2" opacity=".35" stroke-linecap="round"/>
      <path d="${starPath(104, 94, 62, 33)}" fill="#e07a10" stroke="#e07a10" stroke-width="16" stroke-linejoin="round" transform="translate(4 6)"/>
      <path d="${starPath(104, 94, 62, 33)}" fill="url(#st)" stroke="url(#st)" stroke-width="14" stroke-linejoin="round"/>
      <path d="M104 26L88 74 46 78" stroke="#fff" stroke-width="7" fill="none" opacity=".75" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${starPath(34, 48, 13, 4, 4)}" fill="#fff"/><path d="${starPath(172, 152, 11, 3.4, 4)}" fill="#fff"/><path d="${starPath(168, 34, 7, 2.2, 4)}" fill="#fff"/>`,

    neon_rush: () => `<defs>${lin('bg', '#0c0a35', '#7a1b86')}${lin('s', '#ffe45c', '#ff2e93')}${lin('f', '#2a0f5c', '#080622')}<clipPath id="c"><circle cx="100" cy="92" r="50"/></clipPath></defs>${bg()}${stars(30, 5, 70)}
      <circle cx="100" cy="92" r="62" fill="#ff3fa0" opacity=".28"/><g clip-path="url(#c)"><rect x="40" y="40" width="120" height="110" fill="url(#s)"/>${times(5, (i) => `<rect x="40" y="${90 + i * 9}" width="120" height="${2 + i}" fill="#5c1780"/>`)}</g>
      <rect y="124" width="200" height="76" fill="url(#f)"/><g stroke="#38f2ff" stroke-width="1.3">${times(15, (i) => `<path d="M${100 + (i - 7) * 9} 124L${100 + (i - 7) * 46} 200"/>`)}${[124, 128, 135, 146, 162, 184].map((y) => `<path d="M0 ${y}H200"/>`).join('')}</g>
      <path d="M118 26L72 104h26l-14 62 54 -84h-28l22 -56Z" fill="#0c0a35" transform="translate(4 4)" opacity=".6"/><path d="M118 26L72 104h26l-14 62 54 -84h-28l22 -56Z" fill="#fff" stroke="#38f2ff" stroke-width="4" stroke-linejoin="round"/>`,

    // Domes and minarets at sunset
    turkish_march: () => {
      const minaret = (x, h, col) => `<path d="M${x - 4} 170V${170 - h}h8V170ZM${x - 6.5} ${182 - h}h13v5h-13ZM${x - 5} ${170 - h}L${x} ${146 - h}L${x + 5} ${170 - h}Z" fill="${col}"/>`;
      return `<defs>${lin('bg', '#f0503c', '#ffc65c')}${lin('d', '#3b1a5e', '#1c0c38')}</defs>${bg()}<circle cx="100" cy="98" r="66" fill="#ffe08a" opacity=".8"/>
      <path d="M138 24a19 19 0 1 0 13 32 16 16 0 1 1 -13 -32Z" fill="#fff6d8"/><path d="${starPath(158, 38, 7, 2.8)}" fill="#fff6d8"/>
      ${minaret(24, 84, '#8c3264')}${minaret(176, 84, '#8c3264')}
      <path d="M0 170v-28h30c0 -16 12 -24 24 -26 6 -30 24 -44 46 -50 22 6 40 20 46 50 12 2 24 10 24 26h30v58H0Z" fill="url(#d)"/>
      <path d="M58 114c8 -26 22 -36 42 -42 -14 10 -24 22 -28 42Z" fill="#8a5bb0" opacity=".7"/>
      <path d="M99 48h2v20h-2Z" fill="#ffe08a"/><circle cx="100" cy="47" r="3.4" fill="#ffe08a"/>
      ${minaret(48, 112, '#2b1249')}${minaret(152, 112, '#2b1249')}
      ${times(7, (i) => `<path d="M${61 + i * 13} 132v-6a4 4 0 0 1 8 0v6Z" fill="#ffc65c"/>`)}${times(5, (i) => `<path d="M${56 + i * 19} 172v-16a7 8 0 0 1 14 0v16Z" fill="#ff8a4a"/>`)}
      <rect y="170" width="200" height="30" fill="#1c0c38"/>`;
    },

    swan_lake: () => `<defs>${lin('bg', '#0b4a66', '#7fd6cf')}${lin('w', '#1d8c97', '#063349')}${lin('b', '#ffffff', '#b9dcec')}</defs>${bg()}${stars(24, 2, 70)}
      <circle cx="146" cy="60" r="27" fill="#fffbe6"/><circle cx="146" cy="60" r="42" fill="#fffbe6" opacity=".2"/>
      <path d="M0 118c30 -16 50 -8 74 -14s70 -14 126 4v30H0Z" fill="#0f5f73"/><rect y="126" width="200" height="74" fill="url(#w)"/>
      ${times(7, (i) => `<rect x="${128 + (i % 3) * 5 - i}" y="${132 + i * 9}" width="${36 - i * 2}" height="2" rx="1" fill="#fffbe6" opacity="${0.75 - i * 0.09}"/>`)}
      <g opacity=".28" transform="translate(0 294) scale(1 -1)"><path d="M34 146c-4 -26 22 -40 48 -34 20 4 40 2 56 -14 0 32 -20 52 -56 52Z" fill="#fff"/></g>
      <path d="M46 132C36 112 62 96 62 72 62 56 46 50 38 58 34 62 34 66 36 69L22 74c-2 -18 8 -34 24 -34 20 0 32 16 30 36 -1 14 -8 22 -8 32Z" fill="url(#b)"/>
      <path d="M36 64L20 72c-3 2 -2 5 1 5l16 -4Z" fill="#ff9a3c"/><path d="M33 60l6 -2 0 9 -5 2Z" fill="#14303f"/>
      <path d="M36 134C34 108 66 98 90 106c22 6 48 -4 66 -28 4 40 -26 72 -70 72 -26 0 -48 -2 -50 -16Z" fill="url(#b)"/>
      <path d="M70 116c22 -10 50 -8 74 -26 -8 26 -34 40 -60 38M78 130c18 0 36 -4 50 -16" stroke="#8fbdd2" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M18 151h142" stroke="#d8f6f4" stroke-width="2.4" opacity=".7" stroke-linecap="round"/>`,

    // Crescent moon over a still bay
    nocturne: () => `<defs>${lin('bg', '#1c1250', '#a45ab0')}${lin('m', '#fff8dc', '#ffcf9a', 'x1="0" y1="0" x2="1" y2="1"')}${lin('w', '#5b3090', '#170c3c')}</defs>${bg()}${stars(46, 7, 120)}
      <circle cx="104" cy="76" r="68" fill="#ffe6c0" opacity=".12"/><path d="M116 22a54 54 0 1 0 40 84 44 44 0 1 1 -40 -84Z" fill="url(#m)"/>
      <path d="M8 116c8 -12 24 -12 30 -4 8 -14 34 -12 38 2 10 -4 20 0 22 8H4c-2 -2 0 -5 4 -6Z" fill="#d79ad0" opacity=".75"/><path d="M118 126c6 -10 20 -10 26 -3 8 -10 28 -8 32 4 8 -2 16 2 18 7h-78Z" fill="#c07cc4" opacity=".7"/>
      <rect y="138" width="200" height="62" fill="url(#w)"/>${times(6, (i) => `<rect x="${72 - i * 3 + (i % 2) * 9}" y="${144 + i * 8}" width="${52 - i * 4}" height="2.2" rx="1" fill="#ffe2b4" opacity="${0.85 - i * 0.12}"/>`)}
      <path d="M0 140c18 -12 34 -8 44 0ZM200 140c-26 -16 -44 -10 -58 0Z" fill="#170c3c"/>`,

    hungarian_5: () => `<defs>${lin('bg', '#3d0b1c', '#a11a20')}${lin('a', '#ff5a24', '#d3142c')}${lin('b', '#ffc02e', '#ff6a1c')}${lin('c', '#fffbd2', '#ffd23c')}</defs>${bg()}<circle cx="100" cy="116" r="86" fill="#ff5a24" opacity=".25"/>
      <path d="M100 188C46 188 28 148 44 112c4 14 12 18 18 16C50 88 78 66 82 18c26 16 34 40 32 62 8 -4 12 -12 12 -22 24 24 24 44 20 58 6 -2 12 -8 13 -16 18 42 -6 88 -59 88Z" fill="url(#a)"/>
      <path d="M100 186c-34 0 -48 -26 -36 -52 4 8 10 10 14 8 -6 -24 12 -40 18 -66 18 14 24 34 20 52 6 -2 10 -7 11 -13 20 32 6 71 -27 71Z" fill="url(#b)"/>
      <path d="M101 184c-20 0 -28 -16 -20 -32 3 5 7 6 9 5 -2 -14 6 -24 12 -38 12 12 16 24 14 34 4 -1 6 -4 7 -8 10 20 0 39 -22 39Z" fill="url(#c)"/>
      ${[[40, 60, 3], [162, 74, 3.4], [150, 40, 2.4], [54, 34, 2.2], [174, 116, 2.6], [26, 104, 2.4]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffc02e"/>`).join('')}`,

    // Full moon over a breaking storm wave
    moonlight_3: () => `<defs>${lin('bg', '#0a0f33', '#4b3a93')}${rad('m', '#ffffff', '#cfd4ff', 'cx=".38" cy=".34"')}${lin('v', '#5f7bf0', '#141a56')}</defs>${bg()}${stars(26, 4, 80)}
      <circle cx="124" cy="70" r="64" fill="#aeb6ff" opacity=".2"/><circle cx="124" cy="70" r="45" fill="url(#m)"/><g fill="#a9aee4" opacity=".6"><circle cx="110" cy="60" r="8"/><circle cx="136" cy="82" r="11"/><circle cx="140" cy="52" r="5"/></g>
      <path d="M52 0L30 52h16L26 104l46 -62H54L74 0Z" fill="#fff" stroke="#9fb0ff" stroke-width="3" stroke-linejoin="round"/>
      <path d="M0 200V132c26 6 40 -30 78 -34 34 -4 52 20 44 38 -6 -12 -22 -16 -32 -8 -12 10 2 30 30 26 34 -4 50 -26 80 -30v76Z" fill="url(#v)"/>
      <path d="M0 132c26 6 40 -30 78 -34 34 -4 52 20 44 38 -6 -12 -22 -16 -32 -8" stroke="#eef2ff" stroke-width="7" fill="none" stroke-linecap="round"/>
      <path d="M0 160c36 -6 44 18 82 18s70 -24 118 -26M0 180c40 -4 60 14 100 12s70 -16 100 -18" stroke="#8fa4ff" stroke-width="3" fill="none" opacity=".7"/>
      ${[[132, 122], [140, 134], [116, 108], [146, 118]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#eef2ff"/>`).join('')}`,

    bumblebee: () => {
      const hex = (x, y, r, fill) => `<path d="${times(6, (i) => `${i ? 'L' : 'M'}${f1(x + Math.cos((i * TAU) / 6) * r)} ${f1(y + Math.sin((i * TAU) / 6) * r)}`)}Z" fill="${fill}"/>`;
      let comb = '';
      for (let q = -1; q < 7; q++) for (let r = -1; r < 6; r++) comb += hex(q * 36 + 4, r * 41.6 + (q % 2 ? 20.8 : 0), 22, (q * 3 + r * 5) % 4 === 0 ? '#ffdf6b' : (q + r) % 3 === 0 ? '#f59a16' : '#ffb92e');
      return `<defs>${lin('bg', '#d97a0c', '#d97a0c')}${lin('b', '#ffe14d', '#f59a00')}<clipPath id="c"><ellipse cx="104" cy="112" rx="52" ry="37"/></clipPath></defs>${bg()}${comb}
      <ellipse cx="108" cy="128" rx="54" ry="34" fill="#a04f00" opacity=".35"/>
      <g transform="rotate(-12 104 112)"><path d="M156 108l18 5 -18 6Z" fill="#23130f"/><ellipse cx="104" cy="112" rx="52" ry="37" fill="url(#b)"/><g clip-path="url(#c)" fill="#23130f"><rect x="86" y="60" width="17" height="110"/><rect x="117" y="60" width="17" height="110"/><rect x="146" y="60" width="20" height="110"/></g>
      <path d="M62 94c14 -16 52 -22 78 -8" stroke="#fff" stroke-width="6" opacity=".45" fill="none" stroke-linecap="round"/><circle cx="52" cy="108" r="25" fill="#23130f"/><circle cx="44" cy="102" r="8.5" fill="#fff"/><circle cx="42" cy="103" r="4.6" fill="#23130f"/>
      <path d="M44 86C38 70 28 66 20 68M56 84c-2 -16 -8 -22 -16 -24" stroke="#23130f" stroke-width="4" fill="none" stroke-linecap="round"/>
      <path d="M96 78C70 44 78 14 100 16c22 2 24 36 6 62Z" fill="#fff" opacity=".88"/><path d="M108 78C108 40 136 18 152 32c14 14 -8 42 -40 48Z" fill="#e6f7ff" opacity=".82"/></g>`;
    },

    la_campanella: () => `<defs>${lin('bg', '#7c1147', '#e8486a')}${lin('g', '#ffe99c', '#c9720f', 'x1="0" y1="0" x2="1" y2=".4"')}${lin('d', '#a85408', '#6b2b05')}</defs>${bg()}
      <g fill="none" stroke="#ffd1a8" stroke-linecap="round">${times(3, (i) => `<path d="M${38 - i * 13} ${74 - i * 8}a${70 + i * 16} ${70 + i * 16} 0 0 0 0 ${70 + i * 18}M${162 + i * 13} ${74 - i * 8}a${70 + i * 16} ${70 + i * 16} 0 0 1 0 ${70 + i * 18}" stroke-width="${5 - i}" opacity="${0.85 - i * 0.25}"/>`)}</g>
      <g transform="rotate(12 100 40)"><path d="M88 34a12 12 0 1 1 24 0v8H88Z" fill="none" stroke="#ffd566" stroke-width="7"/><circle cx="100" cy="160" r="13" fill="url(#d)"/>
      <path d="M100 40c30 0 38 24 40 54 1 22 8 32 18 42 3 4 1 10 -5 10H47c-6 0 -8 -6 -5 -10 10 -10 17 -20 18 -42 2 -30 10 -54 40 -54Z" fill="url(#g)"/>
      <path d="M84 50c-12 12 -13 34 -14 52 -1 14 -4 24 -10 32" stroke="#fffbe0" stroke-width="8" fill="none" opacity=".8" stroke-linecap="round"/>
      <path d="M61 98c26 6 52 6 78 0M44 134c36 8 76 8 112 0" stroke="#a85408" stroke-width="3.4" fill="none" opacity=".7"/></g>
      <path d="${starPath(38, 38, 9, 2.8, 4)}" fill="#fff3c8"/><path d="${starPath(168, 164, 10, 3, 4)}" fill="#fff3c8"/>`,

    // Golden-hour path heading home beneath twilight stars and fireflies
    sunset_friends: () => `<defs>
      <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#281c62"/><stop offset=".45" stop-color="#c94b76"/><stop offset=".8" stop-color="#ff9452"/><stop offset="1" stop-color="#ffe18c"/></linearGradient>
      ${lin('s', '#fff6c7', '#ff704d')}${rad('g', '#ffe082', '#ffe08200')}${lin('p', '#ffd77a', '#ff8c42')}
      </defs>${bg()}${stars(24, 11, 68, '#fff7dc')}
      <circle cx="100" cy="112" r="78" fill="url(#g)" opacity=".55"/><circle cx="100" cy="112" r="40" fill="url(#s)"/>
      <path d="M10 84c12 -10 30 -8 38 0 12 -6 26 -2 32 6H6Z" fill="#ff9e85" opacity=".45"/>
      <path d="M126 76c10 -8 24 -8 32 0 10 -4 22 0 28 6h-62Z" fill="#ffb08f" opacity=".4"/>
      <path d="M74 84q6 -6 12 0q6 -6 12 0M108 74q5 -5 10 0q5 -5 10 0" stroke="#4c1c4e" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <path d="M0 132c32 -14 60 -6 96 -2 36 4 64 -16 104 -6v76H0Z" fill="#7d2c5a"/>
      <path d="M0 150c36 -10 68 8 106 2 34 -6 60 -16 94 -6v54H0Z" fill="#461844"/>
      <path d="M148 136l16 -13 16 13v18h-32Z" fill="#2d1035"/><rect x="169" y="120" width="5" height="12" fill="#2d1035"/>
      <rect x="157" y="140" width="6" height="7" rx="1" fill="#ffe68a"/><rect x="166" y="140" width="6" height="7" rx="1" fill="#ffe68a"/>
      <path d="M0 164c42 -8 76 10 116 6 32 -4 56 -12 84 -6v36H0Z" fill="#250d34"/>
      <path d="M74 200c10 -22 28 -26 24 -48 6 0 12 22 28 48Z" fill="url(#p)" opacity=".88"/>
      <path d="M22 168v-28m0 0c-14 -4 -18 -20 -6 -28 6 -12 24 -10 26 4 10 6 6 22 -8 24Z" fill="#1c0929"/>
      <path d="${starPath(44, 52, 8, 2.5, 4)}" fill="#fff6c7"/><path d="${starPath(162, 46, 7, 2.2, 4)}" fill="#fff6c7"/>
      ${[[54, 140, 3.2], [68, 124, 2.3], [134, 132, 3], [122, 114, 2.2], [86, 152, 2.4], [142, 162, 2.6]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r * 2.2}" fill="#ffe885" opacity=".25"/><circle cx="${x}" cy="${y}" r="${r}" fill="#fff7bd"/>`).join('')}`,

    // Sunlit adventure trail, bright mountains and a golden compass star
    journey_begins: () => `<defs>
      <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1458cc"/><stop offset=".6" stop-color="#4cc9ff"/><stop offset="1" stop-color="#d8f9ff"/></linearGradient>
      ${rad('sun', '#fff9c4', '#fff9c400')}${lin('h1', '#38cf82', '#17885a')}${lin('h2', '#25a86a', '#0e5c42')}${lin('rd', '#ffe794', '#f2a93b')}
      </defs>${bg()}
      <circle cx="152" cy="54" r="56" fill="url(#sun)" opacity=".8"/><circle cx="152" cy="54" r="22" fill="#fffbe0"/>
      <path d="M14 54c4 -10 18 -12 26 -4 8 -10 26 -8 30 4 8 -2 14 4 14 10H10c-2 -4 0 -8 4 -10Z" fill="#fff" opacity=".88"/>
      <path d="M122 86c4 -8 14 -10 22 -4 6 -8 20 -6 24 4 6 -2 12 2 12 8h-62c-1 -4 1 -6 4 -8Z" fill="#fff" opacity=".8"/>
      <path d="M-8 142L44 76l46 54 44 -48 74 62v56H-8Z" fill="#4f93db"/>
      <path d="M44 76l-15 20 12 4 6 -7 9 6 12 -5Z" fill="#f2fbff"/><path d="M134 82l-13 15 10 3 6 -5 8 5 10 -4Z" fill="#f2fbff"/>
      <path d="M0 144c38 -18 74 -12 114 -2 34 8 56 -12 86 -6v64H0Z" fill="url(#h1)"/>
      <path d="M0 162c44 -14 82 6 122 0 30 -4 52 -12 78 -6v44H0Z" fill="url(#h2)"/>
      <path d="M62 200c14 -24 38 -28 38 -52 10 0 18 24 36 52Z" fill="url(#rd)"/>
      <path d="M120 44q5 -5 10 0q5 -5 10 0M136 32q4 -4 8 0q4 -4 8 0" stroke="#18479c" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <g transform="translate(68 72)">
        <circle r="32" fill="#0d3b91" opacity=".24" transform="translate(2 4)"/>
        <circle r="30" fill="#18479c" stroke="#ffe169" stroke-width="4.5"/>
        <circle r="22" fill="#2466cc" stroke="#8be7ff" stroke-width="1.5"/>
        <path d="${starPath(0, 0, 26, 7.5, 4, -Math.PI / 4)}" fill="#ffd54f"/>
        <path d="M0 -28L7 -7L0 0Z" fill="#ff5470"/><path d="M0 -28L-7 -7L0 0Z" fill="#ff9eb0"/>
        <path d="M0 28L-7 7L0 0Z" fill="#ffffff"/><path d="M0 28L7 7L0 0Z" fill="#cde8ff"/>
        <path d="M28 0L7 7L0 0Z" fill="#ffe169"/><path d="M28 0L7 -7L0 0Z" fill="#fff5b8"/>
        <path d="M-28 0L-7 -7L0 0Z" fill="#ffe169"/><path d="M-28 0L-7 7L0 0Z" fill="#fff5b8"/>
        <circle r="5" fill="#fff9d6" stroke="#18479c" stroke-width="2"/>
      </g>
      <path d="${starPath(30, 34, 8, 2.4, 4)}" fill="#fff"/><path d="${starPath(110, 40, 6.5, 2, 4)}" fill="#fff8c4"/>`
  };

  const cache = {};
  /** data: URL of a song's cover. */
  window.MT.coverUrl = function (songId) {
    if (!cache[songId]) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="600" height="600" preserveAspectRatio="xMidYMid slice">${ART[songId]()}</svg>`;
      cache[songId] = `data:image/svg+xml,${encodeURIComponent(svg.replace(/\s*\n\s*/g, ''))}`;
    }
    return cache[songId];
  };
})();
