// Persistent localStorage store for scores, stars, crowns, favorites, and user settings
window.MT = window.MT || {};

(function () {
  const STORAGE_KEY = 'magic_tiles_3_save_v1';

  const DEFAULT_DATA = {
    settings: {
      lang: 'ko',
      masterVol: 0.85,
      bgmVol: 0.7,
      muted: false,
      difficultyMode: 'normal',
      baseSpeed: 1,
      offsetMs: 0,
      keys: ['KeyD', 'KeyF', 'KeyJ', 'KeyK'],
      keyLabels: ['D', 'F', 'J', 'K'],
      showKeyHints: true,
      gameOver: false, // true = the original rule, one mistake ends the run
      reverb: true,
      theme: 'auto',
      tileStyle: 'classic',
      instrument: 'auto'
    },
    records: {
      // [songId]: { bestScore, stars, crowns, bestCombo, bestAcc, plays }
    },
    favorites: ['canon', 'fur_elise', 'faded_horizons'],
    totals: {
      plays: 0,
      perfects: 0,
      maxCombo: 0
    }
  };

  let state = load();

  function deepMerge(target, src) {
    const out = Object.assign({}, target);
    if (!src || typeof src !== 'object') return out;
    for (const k of Object.keys(src)) {
      if (src[k] && typeof src[k] === 'object' && !Array.isArray(src[k]) && target[k] && typeof target[k] === 'object') {
        out[k] = deepMerge(target[k], src[k]);
      } else {
        out[k] = src[k];
      }
    }
    return out;
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return JSON.parse(JSON.stringify(DEFAULT_DATA));
      const parsed = JSON.parse(raw);
      return deepMerge(JSON.parse(JSON.stringify(DEFAULT_DATA)), parsed);
    } catch (e) {
      return JSON.parse(JSON.stringify(DEFAULT_DATA));
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // Ignore quota / privacy mode errors
    }
  }

  window.MT.Store = {
    getSettings() {
      return state.settings;
    },
    updateSettings(patch) {
      Object.assign(state.settings, patch);
      save();
    },
    resetKeys() {
      state.settings.keys = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'];
      state.settings.keyLabels = ['D', 'F', 'J', 'K'];
      save();
    },
    getRecord(songId) {
      return (
        state.records[songId] || {
          bestScore: 0,
          stars: 0,
          crowns: 0,
          bestCombo: 0,
          bestAcc: 0,
          plays: 0
        }
      );
    },
    saveRun(songId, run) {
      const prev = this.getRecord(songId);
      const isNewBest = run.score > prev.bestScore && run.score > 0;
      const next = {
        bestScore: Math.max(prev.bestScore, run.score),
        stars: Math.max(prev.stars, run.stars),
        crowns: Math.max(prev.crowns, run.crowns),
        bestCombo: Math.max(prev.bestCombo, run.maxCombo),
        bestAcc: Math.max(prev.bestAcc, run.accuracy),
        plays: prev.plays + 1
      };
      state.records[songId] = next;
      state.totals.plays += 1;
      state.totals.perfects += run.perfect || 0;
      state.totals.maxCombo = Math.max(state.totals.maxCombo, run.maxCombo || 0);
      save();
      return { isNewBest, record: next };
    },
    isFavorite(songId) {
      return state.favorites.includes(songId);
    },
    toggleFavorite(songId) {
      const idx = state.favorites.indexOf(songId);
      if (idx >= 0) {
        state.favorites.splice(idx, 1);
      } else {
        state.favorites.push(songId);
      }
      save();
      return idx < 0;
    },
    getAggregateStats(totalSongs) {
      let totalStars = 0;
      let totalCrowns = 0;
      let cleared3Stars = 0;
      for (const id of Object.keys(state.records)) {
        const r = state.records[id];
        totalStars += r.stars || 0;
        totalCrowns += r.crowns || 0;
        if ((r.stars || 0) >= 3) cleared3Stars++;
      }
      return {
        totalStars,
        totalCrowns,
        cleared3Stars,
        totalSongs: totalSongs || 12,
        plays: state.totals.plays,
        perfects: state.totals.perfects,
        maxCombo: state.totals.maxCombo
      };
    }
  };
})();
