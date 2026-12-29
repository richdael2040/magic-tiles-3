// Stage themes (scenery lives in scenes.js), tile finishes and instrument voices
window.MT = window.MT || {};

window.MT.THEMES = {
  auto: {
    id: 'auto',
    nameKo: '자동 (곡 테마)',
    nameEn: 'Auto (Per Song)',
    subKo: '곡 분위기에 맞춰 전환',
    subEn: 'Matches each track',
    accent: '#48e5ff',
  },
  aurora: {
    id: 'aurora',
    nameKo: '오로라 스카이',
    nameEn: 'Aurora Sky',
    subKo: '오로라가 뜬 설산',
    subEn: 'Northern lights over peaks',
    accent: '#4fe0ff',
  },
  sunset: {
    id: 'sunset',
    nameKo: '선셋 로즈',
    nameEn: 'Sunset Glow',
    subKo: '해 지는 바다',
    subEn: 'Sun setting on the sea',
    accent: '#ffb35c',
  },
  neon: {
    id: 'neon',
    nameKo: '미드나잇 네온',
    nameEn: 'Midnight Neon',
    subKo: '네온 도시의 밤',
    subEn: 'Retro city at night',
    accent: '#48e5ff',
  },
  sakura: {
    id: 'sakura',
    nameKo: '사쿠라 드림',
    nameEn: 'Sakura Dream',
    subKo: '보름달 아래 벚꽃',
    subEn: 'Blossoms under the moon',
    accent: '#ff86c2',
  },
  emerald: {
    id: 'emerald',
    nameKo: '에메랄드 미스트',
    nameEn: 'Emerald Mist',
    subKo: '안개 낀 침엽수림',
    subEn: 'Misty pine forest',
    accent: '#5cf5c4',
  }
};

window.MT.TILE_STYLES = [
  {
    id: 'classic',
    nameKo: '클래식 블랙',
    nameEn: 'Classic Gloss',
    subKo: '매직타일 시그니처 피아노 건반',
    subEn: 'Signature piano gloss',
    tapTop: '#1c2440',
    tapBot: '#090c18',
    tapBorder: 'rgba(255, 255, 255, 0.22)',
    holdTop: '#243a7a',
    holdBot: '#10193a' // no fill colours: follows the stage accent
  },
  {
    id: 'sapphire',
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
    holdFillB: '#38bdf8'
  },
  {
    id: 'neon',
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
    holdFillB: '#48e5ff'
  },
  {
    id: 'rosegold',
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
    holdFillB: '#ff7eb3'
  }
];

window.MT.INSTRUMENTS = [
  {
    id: 'auto',
    nameKo: '자동 (곡 맞춤)',
    nameEn: 'Auto (Per Song)',
    subKo: '클래식=피아노 / EDM=신스',
    subEn: 'Best voice per song'
  },
  {
    id: 'grand',
    nameKo: '그랜드 피아노',
    nameEn: 'Grand Piano',
    subKo: '풍부한 콘서트 그랜드 울림',
    subEn: 'Warm acoustic grand'
  },
  {
    id: 'rhodes',
    nameKo: '일렉트릭 피아노',
    nameEn: 'Electric Rhodes',
    subKo: '몽환적인 벨 톤 일렉 피아노',
    subEn: 'Glassy chime keys'
  },
  {
    id: 'edm',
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
