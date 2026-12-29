// Complete UI Controller: Lobby, Song Cards, Preview, Challenges, Theme/Audio Customizer,
// Settings Modal with Live Key Remapper, Gameplay HUD, Pause, Revive Countdown, and Results
window.MT = window.MT || {};

(function () {
  const $ = (id) => document.getElementById(id);
  const icon = (name, cls = '') => `<svg class="i ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const EQ = '<span class="eq"><i></i><i></i><i></i><i></i></span>';

  function codeToLabel(code, key) {
    if (code.startsWith('Key')) return code.slice(3);
    if (code.startsWith('Digit')) return code.slice(5);
    if (code === 'Space') return 'SPC';
    if (key && key.length === 1) return key.toUpperCase();
    return code.replace('Arrow', '').slice(0, 3).toUpperCase();
  }

  class UIController {
    constructor(engine) {
      this.engine = engine;
      this.activeGenre = 'all';
      this.searchQuery = '';
      this.currentRunOpts = {};
      this.currentSong = window.MT.SONGS[0];
      this.listeningLane = -1;
      this.reviveTimer = null;
      this.reviveRemaining = 5;
      this.toastTimer = null;
      this.hudCrownMode = false;
      this.themeArt = {};
      this.launchToken = 0;

      this._bindEvents();
      this.applyLanguage();
      this.syncSettingsUI();
      this.renderAllLobby();
    }

    _bindEvents() {
      // Bottom navigation tabs
      document.querySelectorAll('.nav-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          window.MT.Audio.playUiClick();
          const tab = btn.dataset.tab;
          document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b === btn));
          document.querySelectorAll('.lobby-tab').forEach((el) => el.classList.toggle('active', el.id === `tab-${tab}`));
          this._stopPreview();
          this._syncHeader();
          if (tab === 'challenge') this.renderStats();
          if (tab === 'themes') this.renderCustomizers();
        });
      });

      document.querySelectorAll('.lobby-tab').forEach((tab) => {
        tab.addEventListener('scroll', () => this._syncHeader(), { passive: true });
      });

      // Header quick mute & settings
      $('btn-sound-quick').addEventListener('click', () => {
        const s = window.MT.Store.getSettings();
        const nextMuted = !s.muted;
        window.MT.Store.updateSettings({ muted: nextMuted });
        window.MT.Audio.applySettings();
        this.syncMuteButton();
        this.showToast(window.MT.t(nextMuted ? 'muted_toast' : 'unmuted_toast'));
      });

      $('btn-open-settings').addEventListener('click', () => {
        window.MT.Audio.playUiClick();
        this.syncSettingsUI();
        $('modal-settings').classList.remove('hidden');
      });

      $('btn-close-settings').addEventListener('click', () => this.closeSettings());
      $('modal-settings').addEventListener('click', (e) => {
        if (e.target === $('modal-settings')) this.closeSettings();
      });

      // Featured play button
      $('featured-card').addEventListener('click', () => {
        const featured = window.MT.SONGS.find((s) => s.featured) || window.MT.SONGS[0];
        this.launchSong(featured);
      });

      // Difficulty selector bar in lobby
      $('diff-mode-bar').querySelectorAll('.diff-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          window.MT.Audio.playUiClick();
          const mode = btn.dataset.diff;
          window.MT.Store.updateSettings({ difficultyMode: mode });
          this.syncDifficultyUI();
        });
      });

      // Search & Genre filters
      $('song-search').addEventListener('input', (e) => {
        this.searchQuery = e.target.value.trim().toLowerCase();
        this.renderSongList();
      });

      document.querySelectorAll('.genre-pill').forEach((pill) => {
        pill.addEventListener('click', () => {
          window.MT.Audio.playUiClick();
          this.activeGenre = pill.dataset.genre;
          document.querySelectorAll('.genre-pill').forEach((p) => p.classList.toggle('active', p === pill));
          this.renderSongList();
        });
      });

      // Challenge mode buttons
      $('btn-challenge-speed').addEventListener('click', () => {
        const song = this._getDailySong();
        this.launchSong(song, { speedMult: 1.25 });
      });

      $('btn-challenge-random').addEventListener('click', () => {
        const list = window.MT.SONGS;
        const pick = list[Math.floor(Math.random() * list.length)];
        this.launchSong(pick);
      });

      $('btn-challenge-boss').addEventListener('click', () => {
        const bosses = window.MT.SONGS.filter((s) => s.difficulty === 'extreme');
        const pick = bosses[Math.floor(Math.random() * bosses.length)] || window.MT.SONGS[0];
        this.launchSong(pick);
      });

      $('btn-challenge-sudden').addEventListener('click', () => {
        const pick = this.currentSong || window.MT.SONGS[0];
        this.launchSong(pick, { gameOver: true });
      });

      // Gameplay HUD & Overlays
      $('btn-pause').addEventListener('click', () => {
        window.MT.Audio.playUiClick();
        this.engine.pause();
      });

      $('btn-resume').addEventListener('click', () => {
        window.MT.Audio.playUiClick();
        $('overlay-pause').classList.add('hidden');
        this.engine.resumeWithCountdown();
      });

      $('btn-restart').addEventListener('click', () => {
        window.MT.Audio.playUiClick();
        $('overlay-pause').classList.add('hidden');
        this.launchSong(this.currentSong, this.currentRunOpts);
      });

      $('btn-quit').addEventListener('click', () => {
        window.MT.Audio.playUiClick();
        if (this.engine.score === 0) {
          this.returnToLobby();
          return;
        }
        // The song never ends by itself, so this is where a run gets its results and is saved
        $('overlay-pause').classList.add('hidden');
        this.engine.finishToResults();
      });

      // Revive overlay buttons
      $('btn-revive-yes').addEventListener('click', () => {
        this._clearReviveTimer();
        $('overlay-revive').classList.add('hidden');
        window.MT.Audio.playStar();
        this.engine.revive();
      });

      $('btn-revive-skip').addEventListener('click', () => {
        this._clearReviveTimer();
        $('overlay-revive').classList.add('hidden');
        this.engine.finishToResults();
      });

      // Results buttons
      $('btn-res-lobby').addEventListener('click', () => {
        window.MT.Audio.playUiClick();
        this.returnToLobby();
      });

      $('btn-res-retry').addEventListener('click', () => {
        window.MT.Audio.playUiClick();
        $('overlay-results').classList.add('hidden');
        this.launchSong(this.currentSong, this.currentRunOpts);
      });

      $('btn-res-next').addEventListener('click', () => {
        window.MT.Audio.playUiClick();
        $('overlay-results').classList.add('hidden');
        const idx = window.MT.SONGS.findIndex((s) => s.id === this.currentSong.id);
        const nextSong = window.MT.SONGS[(idx + 1) % window.MT.SONGS.length];
        this.launchSong(nextSong);
      });

      // Settings controls
      this._bindSettingsControls();
    }

    _bindSettingsControls() {
      // Language segmented control
      $('seg-lang').querySelectorAll('button').forEach((btn) => {
        btn.addEventListener('click', () => {
          window.MT.Store.updateSettings({ lang: btn.dataset.val });
          this.syncSettingsUI();
          this.applyLanguage();
          this.renderAllLobby();
        });
      });

      // Master volume
      $('inp-master-vol').addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        $('val-master-vol').textContent = `${val}%`;
        window.MT.Store.updateSettings({ masterVol: val / 100, muted: val === 0 });
        window.MT.Audio.applySettings();
        this.syncMuteButton();
      });

      // BGM balance
      $('inp-bgm-vol').addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        $('val-bgm-vol').textContent = `${val}%`;
        window.MT.Store.updateSettings({ bgmVol: val / 100 });
        window.MT.Audio.applySettings();
      });

      // Speed segmented
      $('seg-speed').querySelectorAll('button').forEach((btn) => {
        btn.addEventListener('click', () => {
          window.MT.Store.updateSettings({ baseSpeed: parseFloat(btn.dataset.val) });
          this.syncSettingsUI();
        });
      });

      // Offset slider
      $('inp-offset').addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        $('val-offset').textContent = `${val > 0 ? '+' : ''}${val} ms`;
        window.MT.Store.updateSettings({ offsetMs: val });
      });

      // Toggles
      $('chk-key-hints').addEventListener('change', (e) => {
        window.MT.Store.updateSettings({ showKeyHints: e.target.checked });
      });
      $('chk-gameover').addEventListener('change', (e) => {
        window.MT.Store.updateSettings({ gameOver: e.target.checked });
      });
      $('chk-reverb').addEventListener('change', (e) => {
        window.MT.Store.updateSettings({ reverb: e.target.checked });
        window.MT.Audio.applySettings();
      });

      // Keybinding remapper
      $('keybind-row').querySelectorAll('.key-cap').forEach((cap) => {
        cap.addEventListener('click', () => {
          const lane = parseInt(cap.dataset.lane, 10);
          this.listeningLane = this.listeningLane === lane ? -1 : lane;
          this.syncKeybindCaps();
        });
      });

      $('btn-reset-keys').addEventListener('click', () => {
        this.listeningLane = -1;
        window.MT.Store.resetKeys();
        this.syncKeybindCaps();
        this.syncHelperKeys();
      });
    }

    handleKeyRemap(ev) {
      if (this.listeningLane < 0) return false;
      ev.preventDefault();
      if (ev.code === 'Escape') {
        this.listeningLane = -1;
        this.syncKeybindCaps();
        return true;
      }
      const s = window.MT.Store.getSettings();
      const keys = s.keys.slice();
      const labels = s.keyLabels.slice();
      const existing = keys.indexOf(ev.code);
      if (existing !== -1 && existing !== this.listeningLane) {
        this.showToast(window.MT.t('key_duplicate'));
        return true;
      }
      keys[this.listeningLane] = ev.code;
      labels[this.listeningLane] = codeToLabel(ev.code, ev.key);
      window.MT.Store.updateSettings({ keys, keyLabels: labels });
      this.listeningLane = -1;
      this.syncKeybindCaps();
      this.syncHelperKeys();
      window.MT.Audio.playUiClick();
      return true;
    }

    closeSettings() {
      this.listeningLane = -1;
      this.syncKeybindCaps();
      $('modal-settings').classList.add('hidden');
    }

    // ==================== RENDER LOBBY ====================
    renderAllLobby() {
      this.syncMuteButton();
      this.syncHelperKeys();
      this.syncDifficultyUI();
      this.renderHeaderStats();
      this.renderFeaturedCard();
      this.renderSongList();
      this.renderStats();
      this.renderCustomizers();
    }

    syncDifficultyUI() {
      const mode = window.MT.Store.getSettings().difficultyMode || 'normal';
      $('diff-mode-bar').querySelectorAll('.diff-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.diff === mode);
      });
      $('diff-mode-desc').textContent = window.MT.t(`diff_desc_${mode}`);
    }

    applyLanguage() {
      document.querySelectorAll('[data-i18n]').forEach((el) => {
        el.textContent = window.MT.t(el.dataset.i18n);
      });
      document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
        el.placeholder = window.MT.t(el.dataset.i18nPlaceholder);
      });
    }

    syncMuteButton() {
      const s = window.MT.Store.getSettings();
      $('sound-icon').setAttribute('href', s.muted || s.masterVol === 0 ? '#i-mute' : '#i-sound');
    }

    syncHelperKeys() {
      const labels = window.MT.Store.getSettings().keyLabels || ['D', 'F', 'J', 'K'];
      $('helper-keys').textContent = labels.join(' · ');
    }

    syncSettingsUI() {
      const s = window.MT.Store.getSettings();
      $('seg-lang').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.val === s.lang));
      $('inp-master-vol').value = Math.round(s.masterVol * 100);
      $('val-master-vol').textContent = `${Math.round(s.masterVol * 100)}%`;
      $('inp-bgm-vol').value = Math.round(s.bgmVol * 100);
      $('val-bgm-vol').textContent = `${Math.round(s.bgmVol * 100)}%`;
      $('seg-speed').querySelectorAll('button').forEach((b) => b.classList.toggle('active', parseFloat(b.dataset.val) === s.baseSpeed));
      $('inp-offset').value = s.offsetMs;
      $('val-offset').textContent = `${s.offsetMs > 0 ? '+' : ''}${s.offsetMs} ms`;
      $('chk-key-hints').checked = !!s.showKeyHints;
      $('chk-gameover').checked = !!s.gameOver;
      $('chk-reverb').checked = !!s.reverb;
      this.syncKeybindCaps();
    }

    syncKeybindCaps() {
      const labels = window.MT.Store.getSettings().keyLabels || ['D', 'F', 'J', 'K'];
      $('keybind-row').querySelectorAll('.key-cap').forEach((cap) => {
        const lane = parseInt(cap.dataset.lane, 10);
        const listening = lane === this.listeningLane;
        cap.classList.toggle('listening', listening);
        cap.textContent = listening ? '?' : labels[lane];
      });
      $('keybind-hint').textContent =
        this.listeningLane >= 0 ? window.MT.t('press_any_key') : window.MT.t('setting_keys_desc');
    }

    _getDailySong() {
      const dayIdx = Math.floor(Date.now() / 86400000) % window.MT.SONGS.length;
      return window.MT.SONGS[dayIdx] || window.MT.SONGS[0];
    }

    renderHeaderStats() {
      const agg = window.MT.Store.getAggregateStats(window.MT.SONGS.length);
      $('total-stars').textContent = agg.totalStars;
      $('total-crowns').textContent = agg.totalCrowns;
    }

    renderFeaturedCard() {
      const song = window.MT.SONGS.find((s) => s.featured) || window.MT.SONGS[0];
      const rec = window.MT.Store.getRecord(song.id);
      const lang = window.MT.Store.getSettings().lang;
      $('featured-art').src = window.MT.coverUrl(song.id);
      $('featured-title').textContent = lang === 'ko' ? song.titleKo.replace(/ \(.*\)$/, '') : song.title;
      $('featured-artist').textContent = `${song.artist} · ${song.bpm} BPM`;
      $('featured-best').textContent = rec.bestScore > 0 ? `BEST ${rec.bestScore.toLocaleString()}` : '';
      this._setAmbient(song);

      const daily = this._getDailySong();
      $('daily-art').dataset.cover = daily.id;
      $('daily-song-label').textContent = lang === 'ko' ? daily.titleKo : daily.title;
      document.querySelectorAll('[data-cover]').forEach((img) => { img.src = window.MT.coverUrl(img.dataset.cover); });
    }

    /** The header turns opaque once the list scrolls beneath it. */
    _syncHeader() {
      const tab = document.querySelector('.lobby-tab.active');
      const limit = tab.id === 'tab-songs' ? 230 : 8;
      document.querySelector('.lobby-header').classList.toggle('solid', tab.scrollTop > limit);
    }

    _setAmbient(song) {
      $('ambient-art').src = window.MT.coverUrl(song.id);
    }

    _stopPreview() {
      if (window.MT.Audio.previewSongId === null) return;
      window.MT.Audio.stopPreview();
      this.renderSongList();
    }

    renderSongList() {
      const container = $('song-list');
      const lang = window.MT.Store.getSettings().lang;
      const previewId = window.MT.Audio.previewSongId;

      const filtered = window.MT.SONGS.filter((song) => {
        if (this.activeGenre === 'favorites' && !window.MT.Store.isFavorite(song.id)) return false;
        if (this.activeGenre !== 'all' && this.activeGenre !== 'favorites' && song.genre !== this.activeGenre) return false;
        if (this.searchQuery) {
          const hay = `${song.title} ${song.titleKo} ${song.artist}`.toLowerCase();
          if (!hay.includes(this.searchQuery)) return false;
        }
        return true;
      });

      container.innerHTML = '';
      if (!filtered.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = window.MT.t(this.activeGenre === 'favorites' ? 'empty_favs' : 'empty_songs');
        container.appendChild(empty);
        return;
      }

      for (const song of filtered) {
        const rec = window.MT.Store.getRecord(song.id);
        const fav = window.MT.Store.isFavorite(song.id);
        const isPrev = previewId === song.id;

        const card = document.createElement('div');
        card.className = `song-card${isPrev ? ' previewing' : ''}`;

        const award = (name, have) => [1, 2, 3].map((i) => icon(name, have >= i ? 'on' : '')).join('');
        card.innerHTML = `
          <button class="song-cover" aria-label="${window.MT.t('preview')}">
            <img src="${window.MT.coverUrl(song.id)}" alt="" />
            <span class="tag">${isPrev ? EQ : icon('sound')}</span>
          </button>
          <div class="song-meta">
            <div class="song-name">${lang === 'ko' ? song.titleKo : song.title}</div>
            <div class="song-artist">${song.artist} · ${song.bpm} BPM</div>
            <div class="song-badges">
              <span class="lv lv-${song.difficulty}">${window.MT.t(`diff_${song.difficulty}`)}</span>
              <span class="awards-mini">${award('star', rec.stars)}</span>
              ${rec.crowns > 0 ? `<span class="awards-mini">${award('crown', rec.crowns)}</span>` : ''}
              ${rec.bestScore > 0 ? `<span class="song-best">${rec.bestScore.toLocaleString()}</span>` : ''}
            </div>
          </div>
          <button class="btn-fav${fav ? ' active' : ''}" aria-label="Favorite" aria-pressed="${fav}">${icon('heart')}</button>
          <button class="btn-round" aria-label="${window.MT.t('play')}">${icon('play')}</button>
        `;

        // The cover previews the song; the rest of the row plays it
        card.querySelector('.song-cover').addEventListener('click', (e) => {
          e.stopPropagation();
          if (window.MT.Audio.previewSongId === song.id) {
            this._stopPreview();
          } else {
            window.MT.Audio.startPreview(song, () => this.renderSongList());
            this._setAmbient(song);
            this.renderSongList();
          }
        });

        card.querySelector('.btn-fav').addEventListener('click', (e) => {
          e.stopPropagation();
          window.MT.Audio.playUiClick();
          window.MT.Store.toggleFavorite(song.id);
          this.renderSongList();
        });

        card.addEventListener('click', () => this.launchSong(song));

        container.appendChild(card);
      }
    }

    renderStats() {
      const agg = window.MT.Store.getAggregateStats(window.MT.SONGS.length);
      $('stat-plays').textContent = agg.plays.toLocaleString();
      $('stat-perfects').textContent = agg.perfects.toLocaleString();
      $('stat-max-combo').textContent = agg.maxCombo.toLocaleString();
      $('stat-cleared').textContent = `${agg.cleared3Stars}/${agg.totalSongs}`;
    }

    renderCustomizers() {
      const s = window.MT.Store.getSettings();
      const lang = s.lang;

      // Stage Themes
      const themeGrid = $('theme-grid');
      themeGrid.innerHTML = '';
      for (const key of Object.keys(window.MT.THEMES)) {
        const th = window.MT.THEMES[key];
        const el = document.createElement('button');
        el.className = `theme-tile${s.theme === th.id ? ' active' : ''}`;
        el.innerHTML = `
          <span class="theme-art" style="background-image:url(${this._themeArt(th.id)})"><span class="theme-check">${icon('check')}</span></span>
          <span class="theme-name">${lang === 'ko' ? th.nameKo : th.nameEn}</span>
          <span class="theme-sub">${lang === 'ko' ? th.subKo : th.subEn}</span>
        `;
        el.addEventListener('click', () => {
          window.MT.Audio.playUiClick();
          window.MT.Store.updateSettings({ theme: th.id });
          this.renderCustomizers();
        });
        themeGrid.appendChild(el);
      }

      // Tile Styles
      const tileGrid = $('tile-style-grid');
      tileGrid.innerHTML = '';
      for (const ts of window.MT.TILE_STYLES) {
        const btn = document.createElement('button');
        btn.className = `choice-chip${s.tileStyle === ts.id ? ' active' : ''}`;
        btn.innerHTML = `
          <span class="tile-swatch" style="background:linear-gradient(${ts.tapTop},${ts.tapBot});border-color:${ts.tapBorder}"></span>
          <span><b>${lang === 'ko' ? ts.nameKo : ts.nameEn}</b><small>${lang === 'ko' ? ts.subKo : ts.subEn}</small></span>
        `;
        btn.addEventListener('click', () => {
          window.MT.Audio.playUiClick();
          window.MT.Store.updateSettings({ tileStyle: ts.id });
          this.renderCustomizers();
        });
        tileGrid.appendChild(btn);
      }

      // Instrument Voices (plays a warm chord sample when chosen!)
      const instGrid = $('instrument-grid');
      instGrid.innerHTML = '';
      for (const inst of window.MT.INSTRUMENTS) {
        const btn = document.createElement('button');
        btn.className = `choice-chip${s.instrument === inst.id ? ' active' : ''}`;
        btn.innerHTML = `
          <span><b>${lang === 'ko' ? inst.nameKo : inst.nameEn}</b><small>${lang === 'ko' ? inst.subKo : inst.subEn}</small></span>
        `;
        btn.addEventListener('click', () => {
          window.MT.Store.updateSettings({ instrument: inst.id });
          window.MT.Audio.playMelody(['C5', 'E5', 'G5', 'B5'], {
            voice: inst.id === 'auto' ? 'grand' : inst.id,
            duration: 0.9,
            velocity: 0.78
          });
          this.renderCustomizers();
        });
        instGrid.appendChild(btn);
      }
    }

    /** Small rendering of the real stage scenery; "auto" shows two of them side by side. */
    _themeArt(id) {
      if (!this.themeArt[id]) {
        let cv;
        if (id === 'auto') {
          cv = document.createElement('canvas');
          cv.width = 260;
          cv.height = 460;
          const c = cv.getContext('2d');
          c.drawImage(window.MT.paintScene('sunset', false, 260, 460, 1), 0, 0);
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(190, 0);
          c.lineTo(70, 460);
          c.lineTo(0, 460);
          c.clip();
          c.drawImage(window.MT.paintScene('aurora', false, 260, 460, 1), 0, 0);
        } else {
          cv = window.MT.paintScene(id, false, 260, 460, 1);
        }
        this.themeArt[id] = cv.toDataURL('image/jpeg', 0.86);
      }
      return this.themeArt[id];
    }

    // ==================== GAME FLOW ====================
    launchSong(song, opts = {}) {
      this.currentSong = song;
      this.currentRunOpts = opts;
      this.hudCrownMode = false;

      window.MT.Audio.stopPreview();
      if (document.activeElement) document.activeElement.blur(); // a focused field would swallow the lane keys
      $('overlay-pause').classList.add('hidden');
      $('overlay-revive').classList.add('hidden');
      $('overlay-results').classList.add('hidden');

      $('view-lobby').classList.remove('active');
      $('view-game').classList.add('active');

      const lang = window.MT.Store.getSettings().lang;
      $('hud-song-name').textContent = lang === 'ko' ? song.titleKo : song.title;
      $('pause-song-title').textContent = lang === 'ko' ? song.titleKo : song.title;

      // Reset milestones to stars
      this._setMilestoneMode(false, []);

      this._setAmbient(song);
      window.MT.Audio.ensureContext(); // inside the click, so browsers allow sound

      // Wait for the piano samples, but never hold the game up for long
      const token = ++this.launchToken;
      const ready = window.MT.Audio.pianoReady
        ? Promise.resolve()
        : Promise.race([window.MT.Audio.loadPiano(), new Promise((r) => setTimeout(r, 6000))]);
      this.engine.stop();
      $('game-loading').classList.toggle('hidden', window.MT.Audio.pianoReady);
      ready.then(() => requestAnimationFrame(() => {
        if (token !== this.launchToken) return;
        this.engine.startSong(song, opts);
        $('game-loading').classList.add('hidden');
      }));
    }

    returnToLobby() {
      this._clearReviveTimer();
      this.launchToken++;
      this.engine.stop();
      $('overlay-pause').classList.add('hidden');
      $('overlay-revive').classList.add('hidden');
      $('overlay-results').classList.add('hidden');
      $('view-game').classList.remove('active');
      $('view-lobby').classList.add('active');
      this.renderAllLobby();
    }

    onHudUpdate(data) {
      const scoreEl = $('hud-score');
      scoreEl.textContent = data.score.toLocaleString();
      if (data.scorePop) {
        scoreEl.classList.remove('pop');
        void scoreEl.offsetWidth; // restart the animation
        scoreEl.classList.add('pop');
      }

      $('hud-speed').textContent = `${data.speed.toFixed(data.speed % 1 === 0 ? 1 : 2)}x`;
      if (data.diffBadge) {
        const dp = $('hud-diff-pill');
        dp.textContent = data.diffBadge;
        dp.className = `hud-diff ${data.diffBadge.toLowerCase()}`;
      }
      $('hud-mode-badge').classList.toggle('hidden', !data.gameOverOn);
      $('progress-fill').style.width = `${(data.progress * 100).toFixed(1)}%`;

      if (data.forceMilestone || data.isCrownStage !== this.hudCrownMode) {
        this.hudCrownMode = data.isCrownStage;
        this._setMilestoneMode(data.isCrownStage, data.marks);
      }
    }

    _setMilestoneMode(isCrown, marks) {
      $('progress-fill').classList.toggle('crown-mode', isCrown);
      for (let i = 1; i <= 3; i++) {
        const el = $(`ms-${i}`);
        const name = isCrown ? 'crown' : 'star';
        if (el.dataset.icon !== name) {
          el.dataset.icon = name;
          el.innerHTML = icon(name);
        }
        el.classList.toggle('reached', !!marks[i - 1]);
      }
    }

    onPause() {
      $('btn-quit').textContent = window.MT.t(this.engine.score > 0 ? 'finish_song' : 'back_to_songs');
      $('overlay-pause').classList.remove('hidden');
    }

    onReviveOffer() {
      $('overlay-revive').classList.remove('hidden');
      this._clearReviveTimer();
      const totalMs = 5000;
      const startTs = performance.now();
      const ring = $('revive-progress');
      const countEl = $('revive-count');
      const circ = 276.46;
      ring.style.strokeDashoffset = '0';
      countEl.textContent = '5';

      this.reviveTimer = setInterval(() => {
        const elapsed = performance.now() - startTs;
        const leftMs = Math.max(0, totalMs - elapsed);
        const frac = leftMs / totalMs;
        ring.style.strokeDashoffset = String(circ * (1 - frac));
        countEl.textContent = String(Math.max(1, Math.ceil(leftMs / 1000)));
        if (leftMs <= 0) {
          this._clearReviveTimer();
          $('overlay-revive').classList.add('hidden');
          this.engine.finishToResults();
        }
      }, 50);
    }

    _clearReviveTimer() {
      if (this.reviveTimer) {
        clearInterval(this.reviveTimer);
        this.reviveTimer = null;
      }
    }

    onResults(summary) {
      const saved = window.MT.Store.saveRun(summary.song.id, summary);
      const lang = window.MT.Store.getSettings().lang;

      $('result-art').src = window.MT.coverUrl(summary.song.id);
      $('result-song-title').textContent = lang === 'ko' ? summary.song.titleKo : summary.song.title;
      $('result-song-artist').textContent = summary.song.artist;
      $('result-new-best').classList.toggle('hidden', !saved.isNewBest);
      $('result-best-line').textContent = saved.isNewBest ? '' : `BEST ${saved.record.bestScore.toLocaleString()}`;

      $('res-perfect').textContent = summary.perfect.toLocaleString();
      $('res-great').textContent = summary.great.toLocaleString();
      $('res-cool').textContent = summary.cool.toLocaleString();
      $('res-miss').textContent = summary.missed.toLocaleString();
      $('res-combo').textContent = summary.maxCombo.toLocaleString();
      $('res-acc').textContent = `${summary.accuracy}%`;
      $('res-speed').textContent = `${summary.peakSpeed.toFixed(2)}x`;

      // Delayed steps must not leak into the next song if the player leaves quickly
      const token = this.launchToken;
      const later = (fn, ms) => setTimeout(() => token === this.launchToken && fn(), ms);

      const counts = [summary.perfect, summary.great, summary.cool, summary.missed];
      [...$('result-bar').children].forEach((el, i) => {
        el.hidden = !counts[i];
        el.style.flexGrow = 0;
        later(() => { el.style.flexGrow = counts[i]; }, 200);
      });

      // Stamp stars and crowns in one by one
      const starEls = $('result-stars-row').querySelectorAll('.award');
      starEls.forEach((el) => el.classList.remove('earned'));
      starEls.forEach((el, idx) => {
        if (summary.stars > idx) {
          later(() => {
            el.classList.add('earned');
            window.MT.Audio.playAward(idx);
          }, 280 + idx * 260);
        }
      });

      const crownRow = $('result-crowns-row');
      crownRow.classList.toggle('hidden', summary.stars < 3);
      const crownEls = crownRow.querySelectorAll('.award');
      crownEls.forEach((el) => el.classList.remove('earned'));
      if (summary.stars >= 3) {
        crownEls.forEach((el, idx) => {
          if (summary.crowns > idx) {
            later(() => {
              el.classList.add('earned');
              window.MT.Audio.playCrown();
            }, 1100 + idx * 280);
          }
        });
      }

      // Smooth score count-up animation
      const scoreEl = $('result-score');
      const target = summary.score;
      const start = performance.now();
      const dur = 900;
      const animScore = (now) => {
        const p = Math.min(1, (now - start) / dur);
        const eased = 1 - Math.pow(1 - p, 3);
        scoreEl.textContent = Math.round(target * eased).toLocaleString();
        if (p < 1) requestAnimationFrame(animScore);
      };
      requestAnimationFrame(animScore);

      $('overlay-results').classList.remove('hidden');
      this.renderHeaderStats();
    }

    showToast(msg) {
      const el = $('toast');
      el.textContent = msg;
      el.classList.remove('hidden');
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => el.classList.add('hidden'), 1800);
    }
  }

  window.MT.UIController = UIController;
})();
