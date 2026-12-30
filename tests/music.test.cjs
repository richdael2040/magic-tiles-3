const assert = require('node:assert/strict');
const { test } = require('node:test');

global.window = {};
require('../js/audio.js');
require('../js/art.js');
require('../js/songs.js');
require('../js/engine.js');
const mt = window.MT;
const song = id => mt.SONGS.find(s => s.id === id);

test('all covers and charts load at every difficulty for two laps', () => {
  assert.equal(new Set(mt.SONGS.map(s => s.id)).size, mt.SONGS.length);
  for (const s of mt.SONGS) {
    assert.match(mt.coverUrl(s.id), /^data:image\/svg/);
    const raw = s.compose();
    for (const diff of Object.keys(mt.DIFFICULTY_MODES)) {
      for (const lap of [0, 1]) {
        const start = lap * (raw.totalBeats + 2);
        const { tiles, accomp } = mt.buildSongChart(s, lap, start, diff);
        assert.equal(tiles[0].beat, start + raw.events[0].beat);
        assert.ok(tiles.every(t => t.gap > 0 && t.lane >= 0 && t.lane < 4));
        assert.ok(accomp.every((e, i) => !i || accomp[i - 1].beat <= e.beat));
        if (!s.preserveScore) continue;
        // Folding extra notes into a tap must preserve every onset, even on the second lap.
        const played = tiles.flatMap(t => [[t.beat - start, t.notes],
          ...t.follow.map(f => [t.beat - start + f.dt, f.notes])]);
        assert.deepEqual(played, raw.events.map(e => [e.beat, e.notes]));
        assert.ok(accomp.every(e => e.tileBeat <= e.beat && e.tileFrac >= 0 && e.tileFrac < 1));
      }
    }
  }
});

test('the two Canon charts keep their own intro, variation and cadence', () => {
  const full = song('canon').compose();
  assert.equal(full.totalBeats, 57 * 8);
  assert.equal(full.events[8].beat, 16);
  assert.equal(full.accomp[0].beat, 16);
  for (let bar = 0; bar < 57; bar++) {
    assert.ok(full.events.some(e => e.beat === bar * 8), 'bar ' + (bar + 1));
  }
  const piano = song('canon_piano').compose();
  assert.equal(piano.totalBeats, 100);
  assert.deepEqual(piano.events.slice(0, 16).map(e => e.notes), full.events.slice(8, 24).map(e => e.notes));
  for (const s of [full, piano]) {
    assert.ok(s.accomp.every(e => e.beat + e.duration <= s.totalBeats));
    const last = s.events.at(-1);
    assert.equal(last.beat + last.duration, s.totalBeats);
  }
});

test('ending changes playable parts across four uninterrupted passes of the same score', () => {
  const s = song('friends_ending');
  const { events, totalBeats, accomp } = s.compose();
  const { tiles } = mt.buildSongChart(s);
  assert.equal(totalBeats, 128);
  assert.equal(tiles.length, 156);
  const score = [...events, ...accomp];
  const part = (list, start) => list.filter(e => e.beat >= start && e.beat < start + 32);
  const music = start => part(score, start)
    .map(e => [e.beat - start, e.duration, e.notes]).sort();
  assert.ok(score.every(e => e.beat % 32 + e.duration <= 32));
  for (const start of [0, 32, 64, 96]) {
    assert.deepEqual(music(start), music(0));
    const section = part(tiles, start);
    assert.equal(section[0].beat, start);
    assert.equal(section.at(-1).beat + section.at(-1).duration, start + 32);
    assert.ok(section.every((t, i) => !i || t.beat >= section[i - 1].beat + section[i - 1].duration));
    const tie = part(score, start).filter(e => e.beat === start + 11.5 && e.duration === 4.5);
    assert.equal(tie.length, 1);
    assert.equal(section.find(t => t.beat === start + 11.5).isHold, start % 64 === 0);
  }
  assert.equal(new Set([0, 32, 64, 96].map(start =>
    JSON.stringify(part(tiles, start).map(t => t.notes)))).size, 4);
});

test('a change in tap pace reaches the folded melody and backing together', () => {
  const s = song('canon');
  const chart = mt.buildSongChart(s);
  const tile = chart.tiles.find(t => t.beat >= 160 && t.follow.length &&
    chart.accomp.some(e => e.tileBeat === t.beat && e.beat === t.beat + t.follow[0].dt));
  const backing = chart.accomp.find(e => e.tileBeat === tile.beat && e.beat === tile.beat + tile.follow[0].dt);
  const engine = Object.create(mt.GameEngine.prototype);
  const bps = s.bpm / 60;
  let melodyAt, backingAt, now = 0;
  const original = mt.Audio;
  mt.Audio = {
    getTime: () => now, ctxTimeAt: () => now,
    playMelody(notes, opts) { if (opts.when) melodyAt = opts.when; },
    playAccomp(notes, opts) { backingAt = opts.when; }
  };
  try {
    Object.assign(engine, {
      song: s, getBps: () => bps, currentBeat: tile.beat - 0.1,
      _beatAt() { return this.currentBeat; }, _getActiveTheme: () => ({}),
      _emitHud() {}, renderer: { spawnHitBurst() {} }, activeHoldByLane: [],
      followsTaps: true, backTapped: true, backTile: tile.beat - 0.5,
      tapBeat: tile.beat - 0.5, tapShift: 0, pace: 1, sway: 0, ahead: 0, late: 0,
      accomp: [backing], accompCursor: 0
    });
    engine._hitTile(tile, 'PERFECT', 0);
    now = 0.06;
    engine.currentBeat += bps * now;
    engine._scheduleAccomp();
    assert.ok(engine.pace < 1);
    assert.ok(Math.abs(melodyAt - backingAt) < 1e-6);
  } finally {
    mt.Audio = original;
  }
});
