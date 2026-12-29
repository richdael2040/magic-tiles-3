// Magic Tiles 3 authentic stage themes, tile finishes, and instrument voices
window.MT = window.MT || {};

window.MT.THEMES = {
  auto: {
    id: 'auto',
    nameKo: '자동 (곡 테마)',
    nameEn: 'Auto (Per Song)',
    subKo: '곡 분위기에 맞춰 전환',
    subEn: 'Matches each track',
    preview: 'linear-gradient(135deg, #38bdf8 0%, #818cf8 50%, #f472b6 100%)',
    // Falls back to aurora if song doesn't specify one
    sky: ['#78c8ff', '#a8d8ff', '#d6ecff'],
    crownSky: ['#1a1046', '#4c1d95', '#be185d'],
    laneLine: 'rgba(255, 255, 255, 0.36)',
    lanePress: 'rgba(72, 229, 255, 0.28)',
    accent: '#48e5ff',
    accent2: '#a855f7',
    bokeh: ['rgba(255,255,255,0.28)', 'rgba(130,230,255,0.32)', 'rgba(220,180,255,0.26)']
  },
  aurora: {
    id: 'aurora',
    nameKo: '오로라 스카이',
    nameEn: 'Aurora Sky',
    subKo: '매직 타일 클래식 블루',
    subEn: 'Signature Magic Blue',
    preview: 'linear-gradient(180deg, #5cb8ff 0%, #8ccdff 52%, #dceeff 100%)',
    sky: ['#4fa8ff', '#87c8ff', '#d8efff'],
    crownSky: ['#1d1857', '#4f2da8', '#b832a8'],
    laneLine: 'rgba(255, 255, 255, 0.48)',
    lanePress: 'rgba(64, 210, 255, 0.28)',
    accent: '#00c6ff',
    accent2: '#6e5cff',
    bokeh: ['rgba(255,255,255,0.35)', 'rgba(120,230,255,0.32)', 'rgba(255,255,255,0.22)']
  },
  sunset: {
    id: 'sunset',
    nameKo: '선셋 로즈',
    nameEn: 'Sunset Glow',
    subKo: '따뜻한 노을 그라데이션',
    subEn: 'Warm Coral & Violet',
    preview: 'linear-gradient(180deg, #5b4bb7 0%, #c86dd7 50%, #ff9a9e 100%)',
    sky: ['#5c47b8', '#c165c9', '#ff9f9b'],
    crownSky: ['#2b0d3e', '#881353', '#f97316'],
    laneLine: 'rgba(255, 255, 255, 0.36)',
    lanePress: 'rgba(255, 198, 130, 0.28)',
    accent: '#ff8a5b',
    accent2: '#e85dff',
    bokeh: ['rgba(255,230,190,0.34)', 'rgba(255,160,210,0.3)', 'rgba(255,255,255,0.22)']
  },
  neon: {
    id: 'neon',
    nameKo: '미드나잇 네온',
    nameEn: 'Midnight Neon',
    subKo: '사이버 딥 퍼플 & 시안',
    subEn: 'Deep EDM Club Glow',
    preview: 'linear-gradient(180deg, #0d1333 0%, #24195c 52%, #4e1c7a 100%)',
    sky: ['#0f163b', '#221c5e', '#46227a'],
    crownSky: ['#090b1f', '#3b0764', '#9d174d'],
    laneLine: 'rgba(130, 225, 255, 0.24)',
    lanePress: 'rgba(72, 229, 255, 0.24)',
    accent: '#48e5ff',
    accent2: '#ff4fd8',
    bokeh: ['rgba(72,229,255,0.25)', 'rgba(255,79,216,0.24)', 'rgba(167,139,250,0.22)']
  },
  sakura: {
    id: 'sakura',
    nameKo: '사쿠라 드림',
    nameEn: 'Sakura Dream',
    subKo: '부드러운 벚꽃 파스텔',
    subEn: 'Pastel Blossom Sky',
    preview: 'linear-gradient(180deg, #f39ac1 0%, #f9c5d8 52%, #fff0f6 100%)',
    sky: ['#e68ab8', '#f7bed6', '#fff0f7'],
    crownSky: ['#4a154b', '#9d174d', '#ec4899'],
    laneLine: 'rgba(255, 255, 255, 0.52)',
    lanePress: 'rgba(255, 110, 180, 0.26)',
    accent: '#ff4da6',
    accent2: '#a855f7',
    bokeh: ['rgba(255,255,255,0.42)', 'rgba(255,190,225,0.38)', 'rgba(255,240,248,0.3)']
  },
  emerald: {
    id: 'emerald',
    nameKo: '에메랄드 미스트',
    nameEn: 'Emerald Mist',
    subKo: '청량한 민트 & 딥 틸',
    subEn: 'Fresh Teal Aurora',
    preview: 'linear-gradient(180deg, #0d6e7a 0%, #2ab7a9 52%, #b6f5e8 100%)',
    sky: ['#127280', '#38bda9', '#c9faf0'],
    crownSky: ['#062b38', '#0f5c63', '#10b981'],
    laneLine: 'rgba(255, 255, 255, 0.42)',
    lanePress: 'rgba(56, 239, 195, 0.26)',
    accent: '#22e5b8',
    accent2: '#38bdf8',
    bokeh: ['rgba(255,255,255,0.34)', 'rgba(130,255,230,0.32)', 'rgba(180,240,255,0.24)']
  }
};

window.MT.TILE_STYLES = [
  {
    id: 'classic',
    icon: '⬛',
    nameKo: '클래식 블랙',
    nameEn: 'Classic Gloss',
    subKo: '매직타일 시그니처 피아노 건반',
    subEn: 'Signature piano gloss',
    tapTop: '#1c2440',
    tapBot: '#090c18',
    tapBorder: 'rgba(255, 255, 255, 0.22)',
    holdTop: '#243a7a',
    holdBot: '#10193a',
    holdFillA: '#48e5ff',
    holdFillB: '#7c5cff',
    hitTint: 'rgba(120, 210, 255, 0.42)'
  },
  {
    id: 'sapphire',
    icon: '💎',
    nameKo: '사파이어 크리스탈',
    nameEn: 'Sapphire Crystal',
    subKo: '투명한 로열 블루 글래스',
    subEn: 'Deep royal crystal',
    tapTop: '#1e429f',
    tapBot: '#0f1f54',
    tapBorder: 'rgba(130, 220, 255, 0.48)',
    holdTop: '#2563eb',
    holdBot: '#1e1b4b',
    holdFillA: '#67e8f9',
    holdFillB: '#38bdf8',
    hitTint: 'rgba(103, 232, 249, 0.46)'
  },
  {
    id: 'neon',
    icon: '⚡',
    nameKo: '네온 프리즘',
    nameEn: 'Neon Prism',
    subKo: '사이버 네온 테두리 발광',
    subEn: 'Glowing cyber edges',
    tapTop: '#191438',
    tapBot: '#0b081c',
    tapBorder: 'rgba(72, 229, 255, 0.85)',
    holdTop: '#3b145e',
    holdBot: '#150c30',
    holdFillA: '#ff4fd8',
    holdFillB: '#48e5ff',
    hitTint: 'rgba(255, 92, 200, 0.45)'
  },
  {
    id: 'rosegold',
    icon: '🌸',
    nameKo: '로즈 골드',
    nameEn: 'Rose Obsidian',
    subKo: '우아한 벨벳 & 샴페인 골드',
    subEn: 'Velvet plum & gold',
    tapTop: '#3b1d3e',
    tapBot: '#1b0c20',
    tapBorder: 'rgba(255, 205, 165, 0.55)',
    holdTop: '#6b2559',
    holdBot: '#290f28',
    holdFillA: '#ffd479',
    holdFillB: '#ff7eb3',
    hitTint: 'rgba(255, 185, 210, 0.46)'
  }
];

window.MT.INSTRUMENTS = [
  {
    id: 'auto',
    icon: '✨',
    nameKo: '자동 (곡 맞춤)',
    nameEn: 'Auto (Per Song)',
    subKo: '클래식=피아노 / EDM=신스',
    subEn: 'Best voice per song'
  },
  {
    id: 'grand',
    icon: '🎹',
    nameKo: '그랜드 피아노',
    nameEn: 'Grand Piano',
    subKo: '풍부한 콘서트 그랜드 울림',
    subEn: 'Warm acoustic grand'
  },
  {
    id: 'rhodes',
    icon: '🎶',
    nameKo: '일렉트릭 피아노',
    nameEn: 'Electric Rhodes',
    subKo: '몽환적인 벨 톤 일렉 피아노',
    subEn: 'Glassy chime keys'
  },
  {
    id: 'edm',
    icon: '🎧',
    nameKo: 'EDM 신스 플럭',
    nameEn: 'EDM Synth Pluck',
    subKo: '강렬한 페스티벌 신스 리드',
    subEn: 'Bright festival lead'
  }
];

window.MT.getTheme = function (themeId, songThemeId) {
  if (themeId === 'auto') {
    return window.MT.THEMES[songThemeId] || window.MT.THEMES.aurora;
  }
  return window.MT.THEMES[themeId] || window.MT.THEMES.aurora;
};

window.MT.getTileStyle = function (styleId) {
  return window.MT.TILE_STYLES.find((s) => s.id === styleId) || window.MT.TILE_STYLES[0];
};
