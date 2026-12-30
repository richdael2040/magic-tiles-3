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

test('the C-major ending follows bars 5–48 with ties, rests and the final hold', () => {
  const s = song('friends_ending');
  const { events, totalBeats, accomp } = s.compose();
  assert.equal(totalBeats, 44 * 4);
  assert.equal(events.length, 213);
  assert.equal(accomp.length, 0);
  const bar = n => (n - 5) * 4;
  const at = (n, offset = 0) => events.find(e => e.beat === bar(n) + offset);
  assert.deepEqual(at(5).notes, ['E4']);
  assert.deepEqual(at(10, 0.5).notes, ['Ab4']);
  assert.equal(at(10, 1.5).duration, 1.5);
  assert.deepEqual(at(14).notes, ['G4']);
  for (const n of [9, 17, 22, 24, 29, 33, 46]) {
    assert.ok(at(n, 3.5).duration > 0.5);
    assert.equal(at(n + 1), undefined);
  }
  assert.equal(at(30, 0.5).duration, 3.5);
  for (const n of [21, 31, 43, 44]) {
    assert.ok(events.every(e => e.beat + e.duration <= bar(n) || e.beat >= bar(n + 1)));
  }
  const last = mt.buildSongChart(s).tiles.at(-1);
  assert.deepEqual(last.notes, ['C5']);
  assert.equal(last.beat, bar(48));
  assert.equal(last.isHold, true);
  assert.equal(last.beat + last.duration, totalBeats);
});

test('the ending finishes once even after misses, without queuing a crown lap', () => {
  const ending = song('friends_ending');
  const { totalBeats } = ending.compose();
  assert.deepEqual(mt.SONGS.filter(s => s.singlePass), [ending]);
  for (const stars of [0, 3]) {
    const engine = Object.create(mt.GameEngine.prototype);
    Object.assign(engine, {
      song: ending, phase: 'playing', loopTotalBeats: totalBeats, currentBeat: 0,
      nextLoopStartBeat: totalBeats + 2, getBps: () => ending.bpm / 60,
      stageStartBeat: 0, starsEarned: stars, starMarks: Array(3).fill(stars === 3),
      checkpoint: 3, activeHoldByLane: [], laneDownCount: [], tiles: [], cb: {},
      _followTempo() {}, getLayout() {}, _scheduleAccomp() {},
      _appendNextLoop() { assert.fail('queued another lap'); }
    });
    engine.currentBeat = totalBeats - 10;
    engine._updatePlaying(0);
    assert.equal(engine.phase, 'playing');
    assert.equal(engine.isCrownStage, false);
    engine.currentBeat = totalBeats;
    engine._updatePlaying(0.4);
    assert.equal(engine.phase, 'results');
  }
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
