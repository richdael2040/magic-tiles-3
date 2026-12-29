// App Bootstrap: wires Audio, GameEngine, UIController, Keyboard, Resize, and Visibility Pause
(function () {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('game-canvas');

    let ui = null;
    const engine = new window.MT.GameEngine(canvas, {
      onHudUpdate: (data) => ui && ui.onHudUpdate(data),
      onPause: () => ui && ui.onPause(),
      onResults: (summary) => ui && ui.onResults(summary)
    });

    ui = new window.MT.UIController(engine);
    window.MT.Engine = engine;
    window.MT.UI = ui;

    // Fetch and decode the piano while the player is still browsing songs
    window.addEventListener('load', () => setTimeout(() => window.MT.Audio.loadPiano(), 200));

    // Global keyboard handler (remapper takes priority when settings open)
    window.addEventListener('keydown', (ev) => {
      if (ui.handleKeyRemap(ev)) return;
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      if (engine.handleKeyDown(ev)) {
        ev.preventDefault();
      }
    });

    window.addEventListener('keyup', (ev) => {
      engine.handleKeyUp(ev);
    });

    // Resize canvas crisply when window or mobile orientation changes
    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (engine.phase !== 'idle') {
          engine.renderer.resize();
        }
      }, 60);
    });

    // Auto-pause if user switches browser tabs during gameplay
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && engine.phase === 'playing') engine.pause();
      if (!document.hidden) updateIfStale();
    });

    // Browsers may keep showing an old copy of the page: look for a newer build and switch to it,
    // never during a song and only once per build.
    async function updateIfStale() {
      if (!location.protocol.startsWith('http')) return;
      try {
        const html = await (await fetch(location.pathname, { cache: 'reload' })).text();
        const latest = (html.match(/data-build="([^"]+)"/) || [])[1];
        if (!latest || latest === document.documentElement.dataset.build) return;
        if (engine.phase !== 'idle' || sessionStorage.getItem('mt_updated_to') === latest) return;
        sessionStorage.setItem('mt_updated_to', latest);
        location.reload();
      } catch (e) {} // offline: keep playing what is loaded
    }
    updateIfStale();
  });
})();
