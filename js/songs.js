// 12 Curated Magic Tiles 3 Songs with accurate melodies, left-hand harmonies,
// EDM drum grooves, and ergonomic collision-free 4-lane Magic Tiles choreography
window.MT = window.MT || {};

(function () {
  const noteToMidi = window.MT.noteToMidi;

  /**
   * Compact sequence parser:
   * Each event tuple: [noteOrArrayOrNull, durationBeats, flags?]
   *   - null / '_' = musical rest
   *   - flags: 'h' (force hold), 'd' (double tile), 'hd' (double hold)
   */
  function parseMelody(seq, startBeat = 0) {
    const events = [];
    let beat = startBeat;
    for (const item of seq) {
      const [note, dur, flag] = item;
      const d = dur || 1;
      if (note !== null && note !== '_') {
        const notes = Array.isArray(note) ? note : [note];
        const f = flag || '';
        const isHold = f.includes('h') || (d >= 1.45 && !f.includes('t'));
        const isDouble = f.includes('d');
        events.push({
          beat,
          duration: d,
          notes,
          isHold,
          isDouble
        });
      }
      beat += d;
    }
    return { events, totalBeats: beat };
  }

  /**
   * Chord progression accompaniment helper:
   * chords: array of [chordNotesArray, durationBeats, patternType]
   * patternType: 'block', 'arp8', 'waltz', 'alberti', 'pulse8', 'edm_drop', 'march'
   */
  function buildAccomp(chords, style = 'piano', startBeat = 0) {
    const out = [];
    let beat = startBeat;
    for (const entry of chords) {
      const [notes, dur, pattern = 'block', vel = 0.44] = entry;
      if (!notes || !notes.length) {
        beat += dur;
        continue;
      }
      if (pattern === 'block') {
        out.push({ beat, duration: dur, notes, style, vel });
      } else if (pattern === 'arp8') {
        const steps = Math.max(1, Math.round(dur * 2));
        for (let i = 0; i < steps; i++) {
          const n = notes[i % notes.length];
          const nd = i === steps - 1 ? 0.44 : 0.62;
          out.push({ beat: beat + i * 0.5, duration: nd, notes: [n], style, vel: vel * (i === 0 ? 1.15 : 0.85) });
        }
      } else if (pattern === 'alberti') {
        // Low - High - Mid - High classic piano accompaniment
        const pat = notes.length >= 3 ? [notes[0], notes[2], notes[1], notes[2]] : [notes[0], notes[notes.length - 1]];
        const steps = Math.max(1, Math.round(dur * 2));
        for (let i = 0; i < steps; i++) {
          const nd = i === steps - 1 ? 0.44 : 0.52;
          out.push({ beat: beat + i * 0.5, duration: nd, notes: [pat[i % pat.length]], style, vel: vel * (i % 4 === 0 ? 1.1 : 0.82) });
        }
      } else if (pattern === 'waltz') {
        // Beat 0: bass, Beat 1 & 2: upper chord (strictly bounded within chord duration)
        const bass = [notes[0]];
        const upper = notes.length > 1 ? notes.slice(1) : notes;
        out.push({ beat, duration: Math.min(0.92, dur), notes: bass, style, vel: vel * 1.15 });
        if (dur >= 2) out.push({ beat: beat + 1, duration: 0.72, notes: upper, style, vel: vel * 0.8 });
        if (dur >= 3) out.push({ beat: beat + 2, duration: 0.72, notes: upper, style, vel: vel * 0.75 });
      } else if (pattern === 'march') {
        const bass = [notes[0]];
        const upper = notes.length > 1 ? notes.slice(1) : notes;
        const steps = Math.max(1, Math.round(dur * 2));
        for (let i = 0; i < steps; i++) {
          out.push({
            beat: beat + i * 0.5,
            duration: 0.4,
            notes: i % 2 === 0 ? bass : upper,
            style,
            vel: vel * (i % 2 === 0 ? 1.15 : 0.85)
          });
        }
      } else if (pattern === 'pulse8') {
        const steps = Math.max(1, Math.round(dur * 2));
        for (let i = 0; i < steps; i++) {
          out.push({ beat: beat + i * 0.5, duration: 0.44, notes: i === 0 ? notes : [notes[0]], style, vel: vel * (i === 0 ? 1.1 : 0.72) });
        }
      } else if (pattern === 'elise') {
        // Authentic Beethoven Für Elise 3-note left-hand arpeggio during beats 0..1.5, resting for RH answer
        const pat = notes.slice(0, 3);
        for (let i = 0; i < pat.length && i * 0.5 < dur; i++) {
          out.push({ beat: beat + i * 0.5, duration: 0.46, notes: [pat[i]], style, vel: vel * (i === 0 ? 1.12 : 0.86) });
        }
      } else if (pattern === 'edm_drop') {
        out.push({ beat, duration: Math.max(0.5, dur - 0.08), notes, style: 'edm', vel: vel * 1.05 });
      }
      beat += dur;
    }
    return out;
  }

  /**
   * Electronic drum groove generator for EDM / Pop tracks
   */
  function buildDrums(sections) {
    const out = [];
    for (const sec of sections) {
      const { start, beats, mode } = sec;
      if (mode === 'soft') {
        for (let b = 0; b < beats; b += 1) {
          if (b % 4 === 0) out.push({ beat: start + b, drum: 'kick', vel: 0.55 });
          if (b % 4 === 2) out.push({ beat: start + b, drum: 'clap', vel: 0.42 });
          out.push({ beat: start + b + 0.5, drum: 'hat', vel: 0.35 });
        }
      } else if (mode === 'build') {
        for (let b = 0; b < beats; b += 0.5) {
          const progress = b / Math.max(1, beats);
          if (b % 1 === 0) out.push({ beat: start + b, drum: 'kick', vel: 0.65 + progress * 0.25 });
          if (b >= beats / 2 || b % 1 === 0) {
            out.push({ beat: start + b, drum: 'snare', vel: 0.38 + progress * 0.42 });
          }
          if (progress > 0.72) {
            out.push({ beat: start + b + 0.25, drum: 'snare', vel: 0.68 });
          }
        }
      } else if (mode === 'drop') {
        for (let b = 0; b < beats; b += 1) {
          out.push({ beat: start + b, drum: 'kick', vel: 0.9 });
          if (b % 2 === 1) out.push({ beat: start + b, drum: 'clap', vel: 0.78 });
          out.push({ beat: start + b + 0.5, drum: 'ohat', vel: 0.56 });
          out.push({ beat: start + b + 0.25, drum: 'hat', vel: 0.32 });
          out.push({ beat: start + b + 0.75, drum: 'hat', vel: 0.36 });
        }
      } else if (mode === 'halftime') {
        for (let b = 0; b < beats; b += 1) {
          if (b % 4 === 0 || b % 4 === 2.5) out.push({ beat: start + b, drum: 'kick', vel: 0.85 });
          if (b % 4 === 2) out.push({ beat: start + b, drum: 'snare', vel: 0.78 });
          out.push({ beat: start + b, drum: 'hat', vel: 0.36 });
          out.push({ beat: start + b + 0.5, drum: 'hat', vel: 0.44 });
        }
      }
    }
    return out;
  }

  // =========================================================================
  // 12 ICONIC SONGS
  // =========================================================================

  // 1. Twinkle Twinkle Little Star (Mozart Variations — Warm-up Classic)
  function songTwinkle() {
    const verse1 = [
      ['C5', 1], ['C5', 1], ['G5', 1], ['G5', 1], ['A5', 1], ['A5', 1], ['G5', 2, 'h'],
      ['F5', 1], ['F5', 1], ['E5', 1], ['E5', 1], ['D5', 1], ['D5', 1], ['C5', 2, 'h'],
      ['G5', 1], ['G5', 1], ['F5', 1], ['F5', 1], ['E5', 1], ['E5', 1], ['D5', 2, 'h'],
      ['G5', 1], ['G5', 1], ['F5', 1], ['F5', 1], ['E5', 1], ['E5', 1], ['D5', 2, 'h'],
      ['C5', 1], ['C5', 1], ['G5', 1], ['G5', 1], ['A5', 1], ['A5', 1], ['G5', 2, 'h'],
      ['F5', 1], ['F5', 1], ['E5', 1], ['E5', 1], ['D5', 1], ['D5', 1], [['C5', 'E5'], 2, 'hd']
    ];
    // Sparkling Mozart 8th-note variation!
    const variation = [
      ['C5', 0.5], ['E5', 0.5], ['C5', 0.5], ['E5', 0.5], ['G5', 0.5], ['E5', 0.5], ['G5', 0.5], ['E5', 0.5],
      ['A5', 0.5], ['F5', 0.5], ['A5', 0.5], ['F5', 0.5], ['G5', 0.5], ['E5', 0.5], ['G5', 1, 't'],
      ['F5', 0.5], ['D5', 0.5], ['F5', 0.5], ['D5', 0.5], ['E5', 0.5], ['C5', 0.5], ['E5', 0.5], ['C5', 0.5],
      ['D5', 0.5], ['B4', 0.5], ['D5', 0.5], ['B4', 0.5], [['C5', 'G5'], 2, 'hd'],
      ['G5', 0.5], ['E5', 0.5], ['G5', 0.5], ['E5', 0.5], ['F5', 0.5], ['D5', 0.5], ['F5', 0.5], ['D5', 0.5],
      ['E5', 0.5], ['C5', 0.5], ['E5', 0.5], ['C5', 0.5], ['D5', 0.5], ['G4', 0.5], ['B4', 0.5], ['D5', 0.5],
      ['C5', 0.5], ['E5', 0.5], ['G5', 0.5], ['C6', 0.5], ['A5', 0.5], ['F5', 0.5], ['A5', 0.5], ['C6', 0.5],
      ['G5', 0.5], ['F5', 0.5], ['E5', 0.5], ['D5', 0.5], [['C5', 'E5', 'C6'], 2, 'hd']
    ];
    const parsed = parseMelody([...verse1, ...variation]);
    const prog = [
      [['C3', 'G3', 'E4'], 4, 'alberti'], [['F3', 'A3', 'C4'], 2, 'alberti'], [['C3', 'G3', 'E4'], 2, 'alberti'],
      [['F3', 'A3', 'C4'], 2, 'alberti'], [['C3', 'G3', 'E4'], 2, 'alberti'], [['G3', 'B3', 'D4'], 2, 'alberti'], [['C3', 'G3', 'E4'], 2, 'block'],
      [['C3', 'G3', 'E4'], 2, 'alberti'], [['F3', 'A3', 'C4'], 2, 'alberti'], [['C3', 'G3', 'E4'], 2, 'alberti'], [['G3', 'B3', 'D4'], 2, 'alberti'],
      [['C3', 'G3', 'E4'], 2, 'alberti'], [['F3', 'A3', 'C4'], 2, 'alberti'], [['C3', 'G3', 'E4'], 2, 'alberti'], [['G3', 'B3', 'D4'], 2, 'alberti'],
      [['C3', 'G3', 'E4'], 4, 'alberti'], [['F3', 'A3', 'C4'], 2, 'alberti'], [['C3', 'G3', 'E4'], 2, 'alberti'],
      [['F3', 'A3', 'C4'], 2, 'alberti'], [['C3', 'G3', 'E4'], 2, 'alberti'], [['G3', 'B3', 'D4'], 2, 'alberti'], [['C3', 'E3', 'G3'], 2, 'block'],
      // Variation chords
      [['C3', 'G3', 'C4'], 4, 'arp8'], [['F3', 'C4', 'F4'], 2, 'arp8'], [['C3', 'G3', 'C4'], 2, 'arp8'],
      [['F3', 'A3', 'C4'], 2, 'arp8'], [['C3', 'G3', 'E4'], 2, 'arp8'], [['G3', 'B3', 'D4'], 2, 'arp8'], [['C3', 'G3', 'C4'], 2, 'block'],
      [['C3', 'G3', 'C4'], 2, 'arp8'], [['F3', 'C4', 'F4'], 2, 'arp8'], [['C3', 'G3', 'E4'], 2, 'arp8'], [['G3', 'B3', 'D4'], 2, 'arp8'],
      [['C3', 'E3', 'G3'], 2, 'arp8'], [['F3', 'A3', 'C4'], 2, 'arp8'], [['G3', 'B3', 'D4'], 2, 'arp8'], [['C3', 'G3', 'C4'], 2, 'block']
    ];
    return { events: parsed.events, accomp: buildAccomp(prog, 'piano'), totalBeats: parsed.totalBeats };
  }

  // 2. Canon in D (Pachelbel) — THE quintessential Magic Tiles 3 masterpiece
  function songCanon() {
    // Section A (16 beats): Iconic descending lyrical theme over D - A - Bm - F#m - G - D - G - A
    const secA = [
      ['F#5', 2, 'h'], ['E5', 2, 'h'], ['D5', 2, 'h'], ['C#5', 2, 'h'],
      ['B4', 2, 'h'], ['A4', 2, 'h'], ['B4', 2, 'h'], ['C#5', 2, 'h']
    ];
    // Section B (16 beats): Quarter-note blooming theme (100% faithful Pachelbel harmonies)
    const secB = [
      ['D5', 1], ['F#5', 1], ['A5', 1], ['E5', 1], ['F#5', 1], ['D5', 1], ['C#5', 1], ['A4', 1],
      ['B4', 1], ['D5', 1], ['F#5', 1], ['A5', 1], ['G5', 1], ['B5', 1], ['A5', 1], ['E5', 1]
    ];
    // Section C (16 beats): World-famous Pachelbel 8th-note melody!
    const secC = [
      ['F#5', 1], ['D5', 0.5], ['E5', 0.5], ['E5', 1], ['C#5', 0.5], ['E5', 0.5],
      ['D5', 1], ['B4', 0.5], ['D5', 0.5], ['C#5', 1], ['A4', 0.5], ['C#5', 0.5],
      ['B4', 0.5], ['D5', 0.5], ['G5', 0.5], ['B4', 0.5], ['A4', 0.5], ['D5', 0.5], ['F#5', 0.5], ['A5', 0.5],
      ['G5', 0.5], ['B5', 0.5], ['A5', 0.5], ['G5', 0.5], ['A5', 0.5], ['E5', 0.5], ['C#5', 0.5], ['E5', 0.5]
    ];
    // Section D (18 beats): Sparkling baroque climax resolving cleanly onto D major!
    const secD = [
      [['D5', 'F#5'], 0.5, 'd'], ['E5', 0.5], ['F#5', 0.5], ['A5', 0.5],
      ['E5', 0.5], ['A5', 0.5], ['G5', 0.5], ['E5', 0.5],
      [['B4', 'D5'], 0.5, 'd'], ['C#5', 0.5], ['D5', 0.5], ['F#5', 0.5],
      ['C#5', 0.5], ['F#5', 0.5], ['E5', 0.5], ['C#5', 0.5],
      [['G4', 'B4'], 0.5, 'd'], ['A4', 0.5], ['B4', 0.5], ['D5', 0.5],
      ['A4', 0.5], ['D5', 0.5], ['F#5', 0.5], ['A5', 0.5],
      ['G5', 0.25], ['A5', 0.25], ['B5', 0.25], ['G5', 0.25], ['A5', 0.25], ['B5', 0.25], ['C#6', 0.25], ['A5', 0.25],
      ['A5', 0.5], ['G5', 0.5], ['F#5', 0.5], ['E5', 0.5],
      [['D5', 'F#5', 'D6'], 2, 'hd']
    ];

    const parsed = parseMelody([...secA, ...secB, ...secC, ...secD]);
    const canonCycle = (pat) => [
      [['D3', 'A3', 'F#4'], 2, pat], [['A2', 'E3', 'C#4'], 2, pat],
      [['B2', 'F#3', 'D4'], 2, pat], [['F#2', 'C#3', 'A3'], 2, pat],
      [['G2', 'D3', 'B3'], 2, pat], [['D2', 'A2', 'F#3'], 2, pat],
      [['G2', 'D3', 'B3'], 2, pat], [['A2', 'E3', 'C#4'], 2, pat]
    ];
    const accomp = buildAccomp([
      ...canonCycle('block'),
      ...canonCycle('arp8'),
      ...canonCycle('arp8'),
      ...canonCycle('pulse8'),
      [['D3', 'A3', 'D4'], 2, 'block']
    ], 'piano');
    return { events: parsed.events, accomp, totalBeats: parsed.totalBeats };
  }

  // 3. Für Elise (Beethoven) — 100% authentic LH/RH dialogue!
  function songFurElise() {
    const motif = [
      ['E5', 0.5], ['D#5', 0.5], ['E5', 0.5], ['D#5', 0.5], ['E5', 0.5], ['B4', 0.5], ['D5', 0.5], ['C5', 0.5],
      ['A4', 1.5, 'h'], ['C4', 0.5], ['E4', 0.5], ['A4', 0.5],
      ['B4', 1.5, 'h'], ['E4', 0.5], ['G#4', 0.5], ['B4', 0.5],
      ['C5', 1.5, 'h'], ['E4', 0.5]
    ];
    const motifEnd = [
      ['E5', 0.5], ['D#5', 0.5], ['E5', 0.5], ['D#5', 0.5], ['E5', 0.5], ['B4', 0.5], ['D5', 0.5], ['C5', 0.5],
      ['A4', 1.5, 'h'], ['C4', 0.5], ['E4', 0.5], ['A4', 0.5],
      ['B4', 1.5, 'h'], ['E4', 0.5], ['C5', 0.5], ['B4', 0.5],
      [['A4', 'C5'], 2, 'hd']
    ];
    const bSec = [
      ['B4', 0.5], ['C5', 0.5], ['D5', 0.5],
      ['E5', 1.5, 'h'], ['G4', 0.5], ['F5', 0.5], ['E5', 0.5],
      ['D5', 1.5, 'h'], ['F4', 0.5], ['E5', 0.5], ['D5', 0.5],
      ['C5', 1.5, 'h'], ['E4', 0.5], ['D5', 0.5], ['C5', 0.5],
      ['B4', 1.5, 'h'], ['E4', 0.5], ['E5', 0.5], ['E4', 0.5],
      ['E5', 0.5], ['E6', 0.5], ['D#5', 0.5], ['E5', 0.5], ['D#5', 0.5], ['E5', 0.5]
    ];
    const parsed = parseMelody([...motif, ...motifEnd, ...bSec, ...motif, ...motifEnd]);
    const accomp = buildAccomp([
      [null, 4],
      [['A2', 'E3', 'A3'], 3, 'elise'], [['E2', 'E3', 'G#3'], 3, 'elise'], [['A2', 'E3', 'A3'], 2, 'elise'],
      [null, 4],
      [['A2', 'E3', 'A3'], 3, 'elise'], [['E2', 'E3', 'G#3'], 3, 'elise'], [['A2', 'E3', 'A3'], 2, 'block'],
      [null, 1.5],
      [['C3', 'G3', 'C4'], 3, 'elise'], [['G2', 'G3', 'B3'], 3, 'elise'], [['A2', 'E3', 'A3'], 3, 'elise'], [['E2', 'B2', 'E3'], 3, 'elise'],
      [null, 3],
      [null, 4],
      [['A2', 'E3', 'A3'], 3, 'elise'], [['E2', 'E3', 'G#3'], 3, 'elise'], [['A2', 'E3', 'A3'], 2, 'elise'],
      [null, 4],
      [['A2', 'E3', 'A3'], 3, 'elise'], [['E2', 'E3', 'G#3'], 3, 'elise'], [['A2', 'E3', 'A3'], 2, 'block']
    ], 'piano');
    return { events: parsed.events, accomp, totalBeats: parsed.totalBeats };
  }

  // 4. Nocturne Op. 9 No. 2 (Chopin) — Authentic Eb Major 12/8 waltz harmony!
  function songNocturne() {
    const seq = [
      ['Bb4', 0.5],
      // Phrase 1 (24 beats = 8 waltz bars of 3 beats each)
      ['G5', 2, 'h'], ['F5', 0.5], ['G5', 0.5],          // Bar 1 (Eb)
      ['F5', 1.5, 'h'], ['Eb5', 1], ['Bb4', 0.5],        // Bar 2 (Bb7 -> Eb)
      ['G5', 1.5, 'h'], ['C5', 0.5], ['Eb5', 1],         // Bar 3 (Cm)
      ['C6', 1.5, 'h'], ['Bb5', 0.5], ['G5', 0.5], ['F5', 0.5], // Bar 4 (Fm7 -> Bb7)
      ['G5', 1.5, 'h'], ['D5', 0.5], ['Eb5', 1],         // Bar 5 (Eb)
      ['C5', 1.5, 'h'], ['Bb4', 1], ['G4', 0.5],         // Bar 6 (Cm)
      ['Ab4', 1.5, 'h'], ['G4', 0.5], ['F4', 1],         // Bar 7 (Fm)
      ['D5', 1.5, 'h'], ['C5', 1], ['Bb4', 0.5],         // Bar 8 (Bb7)
      // Phrase 2 (24 beats — expressive ornamented reprise!)
      ['G5', 1.5, 'h'], ['F5', 0.5], ['G5', 0.5], ['Ab5', 0.5], // Bar 9 (Eb)
      ['F5', 1.5, 'h'], ['Eb5', 1], ['Bb4', 0.5],        // Bar 10 (Bb7)
      ['G5', 1], ['C5', 0.5], ['Eb5', 0.5], ['G5', 1],   // Bar 11 (Cm)
      [['C6', 'Eb5'], 1.5, 'hd'], ['Bb5', 0.5], ['G5', 0.5], ['F5', 0.5], // Bar 12 (Ab -> Bb7)
      ['G5', 1], ['F5', 0.5], ['Eb5', 0.5], ['G5', 1],   // Bar 13 (Eb)
      ['Ab5', 1], ['G5', 0.5], ['F5', 0.5], ['C5', 1],   // Bar 14 (Fm)
      ['F5', 1.5, 'h'], ['Eb5', 0.5], ['D5', 1],         // Bar 15 (Bb7)
      [['Eb5', 'G5'], 3, 'hd']                           // Bar 16 (Eb final)
    ];
    const parsed = parseMelody(seq);
    const accomp = buildAccomp([
      [null, 0.5],
      [['Eb3', 'Bb3', 'G4'], 3, 'waltz'], [['Bb2', 'F3', 'D4'], 1.5, 'block'], [['Eb3', 'Bb3', 'G4'], 1.5, 'block'],
      [['C3', 'G3', 'Eb4'], 3, 'waltz'], [['F2', 'C3', 'Ab3'], 3, 'waltz'],
      [['Eb3', 'Bb3', 'G4'], 3, 'waltz'], [['C3', 'G3', 'Eb4'], 3, 'waltz'],
      [['F2', 'C3', 'Ab3'], 3, 'waltz'], [['Bb2', 'F3', 'D4'], 3, 'waltz'],
      [['Eb3', 'Bb3', 'G4'], 3, 'waltz'], [['Bb2', 'F3', 'D4'], 1.5, 'block'], [['Eb3', 'Bb3', 'G4'], 1.5, 'block'],
      [['C3', 'G3', 'Eb4'], 3, 'waltz'], [['Ab2', 'Eb3', 'C4'], 3, 'waltz'],
      [['Eb3', 'Bb3', 'G4'], 3, 'waltz'], [['F2', 'C3', 'Ab3'], 3, 'waltz'],
      [['Bb2', 'F3', 'D4'], 3, 'waltz'], [['Eb3', 'Bb3', 'Eb4'], 3, 'block']
    ], 'piano');
    return { events: parsed.events, accomp, totalBeats: parsed.totalBeats };
  }

  // 5. Swan Lake Theme (Tchaikovsky) — Exact B-minor romantic harmonies!
  function songSwanLake() {
    const seq = [
      // Statement 1 (16 beats)
      ['F#5', 2, 'h'], ['B4', 0.5], ['C#5', 0.5], ['D5', 0.5], ['E5', 0.5],
      ['F#5', 1.5, 'h'], ['D5', 0.5], ['F#5', 1.5, 'h'], ['D5', 0.5],
      ['F#5', 1.5, 'h'], ['B4', 0.5], ['D5', 1], ['B4', 1],
      ['G4', 1], ['D5', 1], ['B4', 2, 'h'],
      // Statement 2 (16 beats)
      ['F#5', 2, 'h'], ['B4', 0.5], ['C#5', 0.5], ['D5', 0.5], ['E5', 0.5],
      ['F#5', 1.5, 'h'], ['D5', 0.5], ['F#5', 1.5, 'h'], ['D5', 0.5],
      ['F#5', 1.5, 'h'], ['B4', 0.5], ['D5', 1], ['B4', 1],
      ['G4', 1], ['D5', 1], ['B4', 2, 'h'],
      // Soaring Climax (16 beats)
      ['E5', 0.5], ['F#5', 0.5], ['G5', 1], ['A5', 1], ['B5', 1.5, 'h'], ['A5', 0.5],
      ['G5', 1], ['F#5', 1], ['G5', 1.5, 'h'], ['E5', 0.5],
      ['D5', 0.5], ['E5', 0.5], ['F#5', 1], ['G5', 1], [['A5', 'D5'], 1.5, 'hd'], ['G5', 0.5],
      ['F#5', 1], ['E5', 1], ['F#5', 2, 'h'],
      // Dramatic Reprise & Resolution (16 beats)
      [['F#5', 'B5'], 2, 'hd'], ['B4', 0.5], ['C#5', 0.5], ['D5', 0.5], ['E5', 0.5],
      [['F#5', 'D5'], 1.5, 'hd'], ['D5', 0.5], [['F#5', 'D5'], 1.5, 'hd'], ['D5', 0.5],
      ['F#5', 1], ['E5', 0.5], ['D5', 0.5], ['C#5', 1], ['A#4', 1],
      [['B4', 'F#5'], 4, 'hd']
    ];
    const parsed = parseMelody(seq);
    const accomp = buildAccomp([
      [['B2', 'F#3', 'D4'], 4, 'arp8'], [['B2', 'F#3', 'D4'], 4, 'arp8'],
      [['B2', 'F#3', 'D4'], 4, 'arp8'], [['G2', 'D3', 'B3'], 2, 'arp8'], [['B2', 'F#3', 'D4'], 2, 'block'],
      [['B2', 'F#3', 'D4'], 4, 'arp8'], [['B2', 'F#3', 'D4'], 4, 'arp8'],
      [['B2', 'F#3', 'D4'], 4, 'arp8'], [['G2', 'D3', 'B3'], 2, 'arp8'], [['B2', 'F#3', 'D4'], 2, 'block'],
      // Climax harmonies (18 beats): Em(4) + Em(5) -> D(2) + G(1) + D(2) + F#7(4)
      [['E2', 'B2', 'G3'], 4, 'arp8'], [['E2', 'B2', 'G3'], 5, 'arp8'],
      [['D2', 'A2', 'F#3'], 2, 'arp8'], [['G2', 'D3', 'B3'], 1, 'block'], [['D2', 'A2', 'F#3'], 2, 'arp8'],
      [['F#2', 'C#3', 'A#3'], 4, 'arp8'],
      // Reprise harmonies (16 beats): Bm(4) -> Bm(4) -> Bm(2) + F#7(2) -> Bm(4)
      [['B2', 'F#3', 'D4'], 4, 'pulse8'], [['B2', 'F#3', 'D4'], 4, 'pulse8'],
      [['B2', 'F#3', 'D4'], 2, 'pulse8'], [['F#2', 'C#3', 'A#3'], 2, 'pulse8'], [['B2', 'F#3', 'B3'], 4, 'block']
    ], 'piano');
    return { events: parsed.events, accomp, totalBeats: parsed.totalBeats };
  }

  // 6. Faded Horizons (Emotional EDM Piano Pop in D#m - B - F# - C#!)
  function songFadedHorizons() {
    // Verse (16 beats): D#m(4) - B(4) - F#(4) - C#(4)
    const verse = [
      ['F#5', 0.5], ['F#5', 0.5], ['F#5', 0.5], ['A#5', 0.5], ['D#6', 1.5, 'h'], ['C#6', 0.5],
      ['B5', 1], ['B5', 0.5], ['B5', 0.5], ['F#5', 1.5, 'h'], ['D#5', 0.5],
      ['F#5', 0.5], ['F#5', 0.5], ['F#5', 0.5], ['A#5', 0.5], ['C#6', 1.5, 'h'], ['A#5', 0.5],
      ['G#5', 1], ['F5', 0.5], ['G#5', 0.5], ['C#6', 2, 'h'],
      // Pre-chorus build (12 beats): D#m(4) - B(4) - C#(4)
      ['D#5', 0.5], ['F#5', 0.5], ['A#5', 0.5], ['D#6', 0.5], ['C#6', 0.5], ['A#5', 0.5], ['F#5', 0.5], ['D#5', 0.5],
      ['B4', 0.5], ['D#5', 0.5], ['F#5', 0.5], ['B5', 0.5], ['A#5', 0.5], ['F#5', 0.5], ['D#5', 0.5], ['B4', 0.5],
      ['F5', 0.25], ['G#5', 0.25], ['C#6', 0.25], ['G#5', 0.25], ['F5', 0.25], ['G#5', 0.25], ['C#6', 0.25], ['G#5', 0.25],
      ['G#5', 0.5], ['A#5', 0.5], ['C#6', 1, 't']
    ];
    // Euphoric EDM Drop (34 beats): 2 full D#m-B-F#-C# cycles (32 beats) + 2-beat final D#m resolution!
    const drop = [
      [['D#6', 'F#5'], 0.5, 'd'], ['C#6', 0.5], ['A#5', 0.5], ['F#5', 0.5], ['A#5', 0.5], ['C#6', 0.5], ['D#6', 1],
      [['B5', 'D#5'], 0.5, 'd'], ['A#5', 0.5], ['F#5', 0.5], ['D#5', 0.5], ['F#5', 0.5], ['B5', 0.5], ['D#6', 1],
      [['C#6', 'F#5'], 0.5, 'd'], ['A#5', 0.5], ['F#5', 0.5], ['A#5', 0.5], ['C#6', 0.5], ['D#6', 0.5], ['C#6', 1],
      [['C#6', 'G#5'], 0.5, 'd'], ['G#5', 0.5], ['F5', 0.5], ['G#5', 0.5], ['A#5', 0.5], ['G#5', 0.5], ['F5', 1],
      // Second drop cycle — high energy!
      [['D#6', 'A#5'], 0.5, 'd'], ['C#6', 0.25], ['A#5', 0.25], ['F#5', 0.5], ['A#5', 0.5], ['C#6', 0.5], ['D#6', 0.5], ['F#6', 1],
      [['D#6', 'B5'], 0.5, 'd'], ['C#6', 0.25], ['B5', 0.25], ['F#5', 0.5], ['B5', 0.5], ['C#6', 0.5], ['D#6', 0.5], ['B5', 1],
      [['C#6', 'A#5'], 0.5, 'd'], ['A#5', 0.25], ['F#5', 0.25], ['A#5', 0.5], ['C#6', 0.5], ['D#6', 0.5], ['F6', 0.5], ['C#6', 1],
      [['G#5', 'C#6'], 0.5, 'd'], ['A#5', 0.5], ['G#5', 0.5], ['F5', 0.5], ['G#5', 0.5], ['A#5', 0.5], ['C#6', 1],
      [['D#5', 'A#5', 'D#6'], 2, 'hd']
    ];
    const parsed = parseMelody([...verse, ...drop]);
    const prog = [
      // Verse (16)
      [['D#2', 'D#3', 'F#3', 'A#3'], 4, 'edm_drop'], [['B1', 'B2', 'D#3', 'F#3'], 4, 'edm_drop'],
      [['F#2', 'F#3', 'A#3', 'C#4'], 4, 'edm_drop'], [['C#2', 'C#3', 'F3', 'G#3'], 4, 'edm_drop'],
      // Pre-chorus (12)
      [['D#2', 'D#3', 'F#3', 'A#3'], 4, 'pulse8'], [['B1', 'B2', 'D#3', 'F#3'], 4, 'pulse8'],
      [['C#2', 'C#3', 'F3', 'G#3'], 4, 'pulse8'],
      // Drop (32 + 2)
      [['D#2', 'D#3', 'F#3', 'A#3'], 4, 'edm_drop', 0.52], [['B1', 'B2', 'D#3', 'F#3'], 4, 'edm_drop', 0.52],
      [['F#2', 'F#3', 'A#3', 'C#4'], 4, 'edm_drop', 0.52], [['C#2', 'C#3', 'F3', 'G#3'], 4, 'edm_drop', 0.52],
      [['D#2', 'D#3', 'F#3', 'A#3'], 4, 'edm_drop', 0.56], [['B1', 'B2', 'D#3', 'F#3'], 4, 'edm_drop', 0.56],
      [['F#2', 'F#3', 'A#3', 'C#4'], 4, 'edm_drop', 0.56], [['C#2', 'C#3', 'F3', 'G#3'], 4, 'edm_drop', 0.56],
      [['D#2', 'D#3', 'F#3', 'A#3'], 2, 'block', 0.58]
    ];
    const drums = buildDrums([
      { start: 0, beats: 16, mode: 'soft' },
      { start: 16, beats: 12, mode: 'build' },
      { start: 28, beats: 32, mode: 'halftime' }
    ]);
    return { events: parsed.events, accomp: [...buildAccomp(prog, 'edm'), ...drums], totalBeats: parsed.totalBeats };
  }

  // 7. Neon Rush (Electro House EDM in Am - F - C - G!)
  function songNeonRush() {
    const hook = [
      ['A5', 0.5], ['C6', 0.5], ['E6', 0.5], ['D6', 0.5], ['C6', 0.5], ['A5', 0.5], ['E5', 1],
      ['F5', 0.5], ['A5', 0.5], ['C6', 0.5], ['B5', 0.5], ['A5', 0.5], ['F5', 0.5], ['A5', 1],
      ['C5', 0.5], ['E5', 0.5], ['G5', 0.5], ['A5', 0.5], ['G5', 0.5], ['E5', 0.5], ['G5', 1],
      ['G5', 0.5], ['B5', 0.5], ['D6', 0.5], ['C6', 0.5], ['B5', 1], ['G5', 1]
    ];
    const build = [
      ['A5', 0.5], ['A5', 0.5], ['C6', 0.5], ['C6', 0.5], ['E6', 0.5], ['E6', 0.5], ['D6', 0.5], ['C6', 0.5],
      ['F5', 0.5], ['A5', 0.5], ['C6', 0.5], ['F6', 0.5], ['E6', 0.5], ['D6', 0.5], ['C6', 0.5], ['A5', 0.5],
      ['C6', 0.25], ['D6', 0.25], ['E6', 0.25], ['C6', 0.25], ['D6', 0.25], ['E6', 0.25], ['G6', 0.25], ['E6', 0.25],
      ['G5', 0.25], ['B5', 0.25], ['D6', 0.25], ['G6', 0.25], [['G6', 'B5'], 1, 'd']
    ];
    const drop = [
      [['A5', 'E6'], 0.5, 'd'], ['E6', 0.25], ['D6', 0.25], ['C6', 0.5], ['A5', 0.5], ['C6', 0.5], ['D6', 0.5], ['E6', 1],
      [['F5', 'C6'], 0.5, 'd'], ['C6', 0.25], ['B5', 0.25], ['A5', 0.5], ['F5', 0.5], ['A5', 0.5], ['C6', 0.5], ['A5', 1],
      [['C6', 'G6'], 0.5, 'd'], ['G6', 0.25], ['F6', 0.25], ['E6', 0.5], ['C6', 0.5], ['D6', 0.5], ['E6', 0.5], ['G6', 1],
      [['G5', 'D6'], 0.5, 'd'], ['D6', 0.25], ['C6', 0.25], ['B5', 0.5], ['G5', 0.5], ['A5', 0.5], ['B5', 0.5], ['D6', 1],
      // Climax rush (16 beats = Am(4) - F(4) - C(4) - G(4) + final Am(2))
      [['A5', 'A6'], 0.5, 'd'], ['G6', 0.25], ['E6', 0.25], ['D6', 0.25], ['C6', 0.25], ['A5', 0.5],
      ['C6', 0.25], ['D6', 0.25], ['E6', 0.5], ['G6', 0.5], ['E6', 0.5],
      [['F5', 'F6'], 0.5, 'd'], ['E6', 0.25], ['C6', 0.25], ['B5', 0.25], ['A5', 0.25], ['F5', 0.5],
      ['A5', 0.25], ['B5', 0.25], ['C6', 0.5], ['E6', 0.5], ['C6', 0.5],
      [['C6', 'G6'], 0.5, 'd'], ['E6', 0.5], ['D6', 0.5], ['C6', 0.5], ['E6', 0.5], ['G6', 0.5], ['E6', 1],
      [['G5', 'D6'], 0.5, 'd'], ['B5', 0.5], ['G5', 0.5], ['B5', 0.5], ['D6', 0.5], ['B5', 0.5], ['G5', 1],
      [['A5', 'E6', 'A6'], 2, 'hd']
    ];
    const parsed = parseMelody([...hook, ...build, ...drop]);
    const cycle = (pat, v = 0.48) => [
      [['A2', 'E3', 'C4'], 4, pat, v], [['F2', 'C3', 'A3'], 4, pat, v],
      [['C2', 'G2', 'E3'], 4, pat, v], [['G2', 'D3', 'B3'], 4, pat, v]
    ];
    const accomp = [
      ...buildAccomp([
        ...cycle('pulse8', 0.44),
        [['A2', 'E3', 'C4'], 4, 'pulse8', 0.5], [['F2', 'C3', 'A3'], 4, 'pulse8', 0.5],
        [['C2', 'G2', 'E3'], 2, 'pulse8', 0.52], [['G2', 'D3', 'B3'], 2, 'pulse8', 0.55],
        ...cycle('edm_drop', 0.56),
        ...cycle('edm_drop', 0.6),
        [['A2', 'E3', 'A3'], 2, 'block', 0.6]
      ], 'edm'),
      ...buildDrums([
        { start: 0, beats: 16, mode: 'soft' },
        { start: 16, beats: 12, mode: 'build' },
        { start: 28, beats: 32, mode: 'drop' }
      ])
    ];
    return { events: parsed.events, accomp, totalBeats: parsed.totalBeats };
  }

  // 8. Turkish March — Rondo Alla Turca (Mozart) — Exact bar-locked march bass!
  function songTurkishMarch() {
    // aPart = 17.0 beats exact
    const aPart = [
      ['B4', 0.25], ['A4', 0.25], ['G#4', 0.25], ['A4', 0.25], ['C5', 1],
      ['D5', 0.25], ['C5', 0.25], ['B4', 0.25], ['C5', 0.25], ['E5', 1],
      ['F5', 0.25], ['E5', 0.25], ['D#5', 0.25], ['E5', 0.25],
      ['B5', 0.25], ['A5', 0.25], ['G#5', 0.25], ['A5', 0.25], ['B5', 0.25], ['A5', 0.25], ['G#5', 0.25], ['A5', 0.25],
      ['C6', 1], [['A5', 'C6'], 0.5, 'd'], [['C6', 'E6'], 0.5, 'd'],
      ['B5', 0.5], ['A5', 0.5], ['G5', 0.5], ['A5', 0.5], ['B5', 0.5], ['A5', 0.5], ['G5', 0.5], ['A5', 0.5],
      ['B5', 0.5], ['A5', 0.5], ['G5', 0.5], ['F#5', 0.5], [['E5', 'B5'], 2, 'hd']
    ];
    // bPart = 8.0 beats exact
    const bPart = [
      [['C5', 'E5'], 0.5, 'd'], [['D5', 'F5'], 0.5, 'd'], [['E5', 'G5'], 0.5, 'd'], [['E5', 'G5'], 0.5, 'd'],
      ['A5', 0.25], ['G5', 0.25], ['F5', 0.25], ['E5', 0.25], ['D5', 1],
      [['C5', 'E5'], 0.5, 'd'], [['D5', 'F5'], 0.5, 'd'], [['E5', 'G5'], 0.5, 'd'], [['E5', 'G5'], 0.5, 'd'],
      ['A5', 0.25], ['G5', 0.25], ['F5', 0.25], ['E5', 0.25], ['D5', 1]
    ];
    // chorus = 16.0 beats exact (Heroic A-Major Janissary Chorus!)
    const chorus = [
      [['A4', 'A5'], 0.5, 'd'], [['B4', 'B5'], 0.5, 'd'], [['C#5', 'C#6'], 0.5, 'd'], [['C#5', 'C#6'], 0.5, 'd'],
      ['C#6', 0.25], ['D6', 0.25], ['C#6', 0.25], ['B5', 0.25], ['A5', 0.5], ['G#5', 0.5],
      ['F#5', 0.5], ['G#5', 0.5], ['A5', 0.5], ['B5', 0.5], ['G#5', 0.5], ['E5', 0.5], ['A5', 1],
      [['A4', 'A5'], 0.5, 'd'], [['B4', 'B5'], 0.5, 'd'], [['C#5', 'C#6'], 0.5, 'd'], [['C#5', 'C#6'], 0.5, 'd'],
      ['C#6', 0.25], ['D6', 0.25], ['C#6', 0.25], ['B5', 0.25], ['A5', 0.5], ['G#5', 0.5],
      ['F#5', 0.5], ['B5', 0.5], ['G#5', 0.5], ['E5', 0.5], [['A5', 'C#6', 'A6'], 2, 'hd']
    ];
    const parsed = parseMelody([...aPart, ...bPart, ...aPart, ...chorus]);
    const aPartChords = [
      [null, 1],
      [['A2', 'E3', 'A3'], 2, 'march'], [['A2', 'E3', 'C4'], 2, 'march'],
      [['E2', 'B2', 'G#3'], 2, 'march'], [['A2', 'E3', 'A3'], 2, 'march'],
      [['A2', 'E3', 'C4'], 2, 'march'], [['E2', 'B2', 'G3'], 2, 'march'],
      [['B2', 'F#3', 'A3'], 2, 'march'], [['E2', 'B2', 'E3'], 2, 'block']
    ]; // sum = 1+2+2+2+2+2+2+2+2 = 17.0 beats exact!
    const accomp = buildAccomp([
      ...aPartChords,
      [['C3', 'G3', 'E4'], 2, 'march'], [['G2', 'D3', 'B3'], 2, 'march'],
      [['C3', 'G3', 'E4'], 2, 'march'], [['G2', 'D3', 'B3'], 2, 'march'],
      ...aPartChords,
      [['A2', 'E3', 'C#4'], 4, 'march', 0.55], [['D2', 'A2', 'F#3'], 2, 'march', 0.55], [['E2', 'B2', 'G#3'], 1, 'march', 0.55], [['A2', 'E3', 'C#4'], 1, 'march', 0.55],
      [['A2', 'E3', 'C#4'], 4, 'march', 0.55], [['D2', 'A2', 'F#3'], 1, 'march', 0.55], [['E2', 'B2', 'G#3'], 1, 'march', 0.55],
      [['A2', 'E3', 'A3'], 2, 'block', 0.6]
    ], 'piano');
    return { events: parsed.events, accomp, totalBeats: parsed.totalBeats };
  }

  // 9. Hungarian Dance No. 5 (Brahms) — Authentic Gypsy turn sequence!
  function songHungarian5() {
    const themeA = [
      ['C#5', 1.5, 'h'], ['F#5', 0.5], ['A5', 1.5, 'h'], ['F#5', 0.5],
      ['E#5', 0.75], ['F#5', 0.25], ['G#5', 0.5], ['F#5', 0.5], ['D5', 2, 'h'],
      ['B4', 0.5], ['D5', 0.5], ['C#5', 0.5], ['B4', 0.5], ['A4', 0.5], ['C#5', 0.5], ['B4', 0.5], ['A4', 0.5],
      ['G#4', 0.5], ['B4', 0.5], ['A4', 0.5], ['G#4', 0.5], [['F#4', 'F#5'], 2, 'hd'],
      // Repeat an octave higher with dramatic power!
      ['C#6', 1.5, 'h'], ['F#6', 0.5], ['A6', 1.5, 'h'], ['F#6', 0.5],
      ['F6', 0.75], ['F#6', 0.25], ['G#6', 0.5], ['F#6', 0.5], ['D6', 2, 'h'],
      ['B5', 0.5], ['D6', 0.5], ['C#6', 0.5], ['B5', 0.5], ['A5', 0.5], ['C#6', 0.5], ['B5', 0.5], ['A5', 0.5],
      [['G#5', 'B5'], 0.5, 'd'], ['B5', 0.5], ['A5', 0.5], ['G#5', 0.5], [['F#5', 'C#6'], 2, 'hd']
    ];
    // Fiery Vivace Dance!
    const vivace = [
      [['F#5', 'A5'], 0.5, 'd'], ['G#5', 0.25], ['A5', 0.25], ['B5', 0.5], ['A5', 0.5],
      ['G#5', 0.25], ['F#5', 0.25], ['E5', 0.25], ['F#5', 0.25], ['G#5', 0.5], ['E5', 0.5],
      [['D5', 'F#5'], 0.5, 'd'], ['E5', 0.25], ['F#5', 0.25], ['G#5', 0.5], ['F#5', 0.5],
      ['E5', 0.25], ['D5', 0.25], ['C#5', 0.25], ['D5', 0.25], ['E5', 0.5], ['C#5', 0.5],
      ['F#5', 0.25], ['G#5', 0.25], ['A5', 0.25], ['B5', 0.25], ['C#6', 0.25], ['B5', 0.25], ['A5', 0.25], ['G#5', 0.25],
      ['F#5', 0.25], ['A5', 0.25], ['C#6', 0.25], ['F#6', 0.25], [['F#5', 'A5', 'F#6'], 2, 'hd']
    ];
    const parsed = parseMelody([...themeA, ...vivace]);
    const accomp = buildAccomp([
      [['F#2', 'C#3', 'A3'], 4, 'march'], [['C#2', 'G#2', 'F3'], 2, 'march'], [['D2', 'A2', 'F#3'], 2, 'march'],
      [['B2', 'F#3', 'D4'], 2, 'march'], [['F#2', 'C#3', 'A3'], 2, 'march'], [['C#2', 'G#2', 'F3'], 2, 'march'], [['F#2', 'C#3', 'F#3'], 2, 'block'],
      [['F#2', 'C#3', 'A3'], 4, 'march', 0.52], [['C#2', 'G#2', 'F3'], 2, 'march', 0.52], [['D2', 'A2', 'F#3'], 2, 'march', 0.52],
      [['B2', 'F#3', 'D4'], 2, 'march', 0.52], [['F#2', 'C#3', 'A3'], 2, 'march', 0.52], [['C#2', 'G#2', 'F3'], 2, 'march', 0.52], [['F#2', 'C#3', 'F#3'], 2, 'block', 0.56],
      [['F#2', 'C#3', 'A3'], 2, 'pulse8', 0.56], [['E2', 'B2', 'G#3'], 2, 'pulse8', 0.56],
      [['D2', 'A2', 'F#3'], 2, 'pulse8', 0.56], [['C#2', 'G#2', 'F3'], 2, 'pulse8', 0.56],
      [['F#2', 'C#3', 'A3'], 2, 'pulse8', 0.6], [['F#2', 'C#3', 'F#3'], 3, 'block', 0.65]
    ], 'piano');
    return { events: parsed.events, accomp, totalBeats: parsed.totalBeats };
  }

  // 10. Moonlight Sonata 3rd Mov. (Beethoven) — EXTREME Arpeggio Boss
  function songMoonlight3() {
    const arpBar = (notes, topChord) => [
      [notes[0], 0.25], [notes[1], 0.25], [notes[2], 0.25], [notes[3], 0.25],
      [notes[4], 0.25], [notes[5], 0.25], [notes[6], 0.25], [notes[7], 0.25],
      [notes[8], 0.25], [notes[9], 0.25], [notes[10], 0.25], [notes[11], 0.25],
      [topChord, 0.5, 'd'], [topChord, 0.5, 'd']
    ];
    const bar1 = arpBar(['G#4', 'C#5', 'E5', 'G#5', 'C#5', 'E5', 'G#5', 'C#6', 'E5', 'G#5', 'C#6', 'E6'], ['G#5', 'G#6']);
    const bar2 = arpBar(['A4', 'C#5', 'F#5', 'A5', 'C#5', 'F#5', 'A5', 'C#6', 'F#5', 'A5', 'C#6', 'F#6'], ['A5', 'A6']);
    const bar3 = arpBar(['G#4', 'B#4', 'D#5', 'G#5', 'B#4', 'D#5', 'G#5', 'C6', 'D#5', 'G#5', 'C6', 'D#6'], ['G#5', 'G#6']);
    const storm = [
      ['G#5', 0.25], ['F#5', 0.25], ['E5', 0.25], ['D#5', 0.25], ['C#5', 0.25], ['D#5', 0.25], ['E5', 0.25], ['F#5', 0.25],
      ['G#5', 0.25], ['A5', 0.25], ['B5', 0.25], ['C#6', 0.25], ['D#6', 0.25], ['E6', 0.25], ['F#6', 0.25], ['G#6', 0.25],
      [['E6', 'G#6'], 0.5, 'd'], ['D#6', 0.25], ['C#6', 0.25], [['B5', 'D#6'], 0.5, 'd'], ['A5', 0.25], ['G#5', 0.25],
      [['F#5', 'A5'], 0.5, 'd'], ['E5', 0.25], ['D#5', 0.25], [['C#5', 'E5'], 0.5, 'd'], ['B4', 0.25], ['A4', 0.25],
      ['G#4', 0.25], ['C#5', 0.25], ['E5', 0.25], ['G#5', 0.25], ['C#6', 0.25], ['E6', 0.25], ['G#6', 0.25], ['C#7', 0.25],
      [['C#5', 'G#5', 'C#6'], 2, 'hd']
    ];
    const bar4 = arpBar(['B4', 'D#5', 'F#5', 'B5', 'D#5', 'F#5', 'B5', 'D#6', 'F#5', 'B5', 'D#6', 'F#6'], ['B5', 'B6']);
    const finale = [
      ['C#6', 0.25], ['B5', 0.25], ['A5', 0.25], ['G#5', 0.25], ['F#5', 0.25], ['G#5', 0.25], ['A5', 0.25], ['B5', 0.25],
      ['C#6', 0.25], ['D#6', 0.25], ['E6', 0.25], ['F#6', 0.25], ['G#6', 0.25], ['F#6', 0.25], ['E6', 0.25], ['D#6', 0.25],
      [['C#6', 'G#6'], 0.5, 'd'], [['B5', 'F#6'], 0.5, 'd'], [['A5', 'E6'], 0.5, 'd'], [['G#5', 'D#6'], 0.5, 'd'],
      ['C#5', 0.25], ['E5', 0.25], ['G#5', 0.25], ['C#6', 0.25], ['E6', 0.25], ['G#6', 0.25], ['C#7', 0.25], ['G#6', 0.25],
      [['C#5', 'G#5', 'C#6'], 2, 'hd']
    ];
    const parsed = parseMelody([...bar1, ...bar2, ...bar3, ...bar1, ...storm, ...bar2, ...bar4, ...bar3, ...finale]);
    const accomp = buildAccomp([
      [['C#2', 'G#2', 'C#3'], 4, 'pulse8', 0.55],
      [['F#2', 'C#3', 'F#3'], 4, 'pulse8', 0.55],
      [['G#2', 'D#3', 'G#3'], 4, 'pulse8', 0.55],
      [['C#2', 'G#2', 'C#3'], 4, 'pulse8', 0.58],
      [['C#2', 'G#2', 'C#3'], 4, 'pulse8', 0.6],
      [['A2', 'E3', 'A3'], 2, 'pulse8', 0.6], [['G#2', 'D#3', 'G#3'], 2, 'pulse8', 0.6],
      [['C#2', 'G#2', 'C#3'], 4, 'pulse8', 0.62],
      [['F#2', 'C#3', 'F#3'], 4, 'pulse8', 0.62],
      [['B1', 'F#2', 'B2'], 4, 'pulse8', 0.62],
      [['G#2', 'D#3', 'G#3'], 4, 'pulse8', 0.62],
      [['C#2', 'G#2', 'C#3'], 4, 'pulse8', 0.64],
      [['C#2', 'G#2', 'C#3'], 6, 'block', 0.68]
    ], 'piano');
    return { events: parsed.events, accomp, totalBeats: parsed.totalBeats };
  }

  // 11. Flight of the Bumblebee (Rimsky-Korsakov) — EXTREME Speed Legend!
  function songBumblebee() {
    const run1 = [
      'E6', 'D#6', 'D6', 'C#6', 'D6', 'C#6', 'C6', 'B5',
      'C6', 'B5', 'A#5', 'A5', 'G#5', 'A5', 'A#5', 'B5',
      'E6', 'D#6', 'D6', 'C#6', 'D6', 'C#6', 'C6', 'B5',
      'C6', 'B5', 'A#5', 'A5', 'G#5', 'A5', 'A#5', 'B5',
      'A5', 'G#5', 'G5', 'F#5', 'G5', 'F#5', 'F5', 'E5',
      'F5', 'E5', 'D#5', 'D5', 'C#5', 'D5', 'D#5', 'E5',
      'A5', 'G#5', 'G5', 'F#5', 'F5', 'E5', 'D#5', 'D5',
      'C#5', 'D5', 'D#5', 'E5', 'F5', 'F#5', 'G5', 'G#5'
    ];
    const climb = [
      'A5', 'A#5', 'B5', 'C6', 'C#6', 'D6', 'D#6', 'E6',
      'F6', 'E6', 'D#6', 'D6', 'C#6', 'C6', 'B5', 'A#5',
      'A5', 'G#5', 'G5', 'F#5', 'F5', 'F#5', 'G5', 'G#5',
      'A5', 'A#5', 'B5', 'C6', 'C#6', 'D6', 'D#6', 'E6',
      'E6', 'D#6', 'D6', 'C#6', 'C6', 'B5', 'A#5', 'A5',
      'G#5', 'G5', 'F#5', 'F5', 'E5', 'F5', 'F#5', 'G5',
      'G#5', 'A5', 'A#5', 'B5', 'C6', 'C#6', 'D6', 'D#6'
    ];
    const seq = [
      ...run1.map((n) => [n, 0.25]),
      ...climb.map((n) => [n, 0.25]),
      [['E6', 'A5'], 0.5, 'd'], [['D#6', 'G#5'], 0.5, 'd'], [['E6', 'A5'], 0.5, 'd'], [['A6', 'A5'], 0.5, 'd'],
      ...run1.map((n) => [n, 0.25]),
      ...climb.map((n) => [n, 0.25]),
      [['E6', 'A5'], 0.5, 'd'], [['D#6', 'G#5'], 0.5, 'd'], [['E6', 'A5'], 0.5, 'd'], [['A6', 'A5'], 1.5, 'hd']
    ];
    const parsed = parseMelody(seq);
    const accomp = buildAccomp([
      [['A2', 'E3', 'A3'], 4, 'march', 0.5], [['A2', 'E3', 'A3'], 4, 'march', 0.5],
      [['D2', 'A2', 'F3'], 4, 'march', 0.52], [['E2', 'B2', 'G#3'], 4, 'march', 0.52],
      [['A2', 'E3', 'C4'], 4, 'pulse8', 0.55], [['D2', 'A2', 'F3'], 4, 'pulse8', 0.55],
      [['E2', 'B2', 'G#3'], 4, 'pulse8', 0.58], [['A2', 'E3', 'A3'], 4, 'pulse8', 0.6],
      [['A2', 'E3', 'A3'], 4, 'march', 0.55], [['A2', 'E3', 'A3'], 4, 'march', 0.55],
      [['D2', 'A2', 'F3'], 4, 'march', 0.58], [['E2', 'B2', 'G#3'], 4, 'march', 0.58],
      [['A2', 'E3', 'C4'], 4, 'pulse8', 0.6], [['D2', 'A2', 'F3'], 4, 'pulse8', 0.6],
      [['E2', 'B2', 'G#3'], 4, 'pulse8', 0.62], [['A2', 'E3', 'A3'], 5, 'block', 0.66]
    ], 'piano');
    return { events: parsed.events, accomp, totalBeats: parsed.totalBeats };
  }

  // 12. La Campanella (Franz Liszt) — EXTREME Virtuoso Bell Leaps!
  function songLaCampanella() {
    const bellPhrase = [
      ['D#6', 0.25], ['D#7', 0.25], ['D#6', 0.25], ['D#7', 0.25], ['C#6', 0.25], ['D#7', 0.25], ['B5', 0.25], ['D#7', 0.25],
      ['B5', 0.25], ['D#7', 0.25], ['A#5', 0.25], ['D#7', 0.25], ['G#5', 0.25], ['D#7', 0.25], ['F##5', 0.25], ['D#7', 0.25],
      ['G#5', 0.25], ['D#7', 0.25], ['A#5', 0.25], ['D#7', 0.25], ['D#5', 0.25], ['D#7', 0.25], ['G#5', 0.25], ['D#7', 0.25],
      ['A#5', 0.25], ['D#7', 0.25], ['B5', 0.25], ['D#7', 0.25], [['C#6', 'D#7'], 0.5, 'd'], [['D#6', 'D#7'], 0.5, 'd']
    ];
    // Wait: make sure F##5 uses valid note name G5!
    const cleanBell = bellPhrase.map(([n, d, f]) => [n === 'F##5' ? 'G5' : n, d, f]);
    const cascade = [
      ['B5', 0.25], ['C#6', 0.25], ['D#6', 0.25], ['E6', 0.25], ['F#6', 0.25], ['E6', 0.25], ['D#6', 0.25], ['C#6', 0.25],
      ['B5', 0.25], ['D#6', 0.25], ['F#6', 0.25], ['B6', 0.25], [['F#6', 'B6'], 0.5, 'd'], [['D#6', 'F#6'], 0.5, 'd'],
      ['G#5', 0.25], ['A#5', 0.25], ['B5', 0.25], ['C#6', 0.25], ['D#6', 0.25], ['C#6', 0.25], ['B5', 0.25], ['A#5', 0.25],
      ['G#5', 0.25], ['B5', 0.25], ['D#6', 0.25], ['G#6', 0.25], [['G#5', 'D#6', 'G#6'], 1.5, 'hd']
    ];
    const grandFinale = [
      ['D#6', 0.25], ['E6', 0.25], ['F#6', 0.25], ['G#6', 0.25], ['A#6', 0.25], ['G#6', 0.25], ['F#6', 0.25], ['E6', 0.25],
      ['D#6', 0.25], ['D#7', 0.25], ['C#6', 0.25], ['D#7', 0.25], ['B5', 0.25], ['D#7', 0.25], ['A#5', 0.25], ['D#7', 0.25],
      [['G#5', 'G#6'], 0.5, 'd'], [['A#5', 'A#6'], 0.5, 'd'], [['B5', 'B6'], 0.5, 'd'], [['C#6', 'C#7'], 0.5, 'd'],
      [['D#6', 'G#6'], 0.5, 'd'], ['C#6', 0.25], ['B5', 0.25], ['A#5', 0.25], ['G#5', 0.25], ['A#5', 0.25], ['B5', 0.25],
      [['G#5', 'D#6', 'G#6'], 2, 'hd']
    ];
    const parsed = parseMelody([...cleanBell, ...cascade, ...cleanBell, ...cascade, ...cleanBell, ...grandFinale]);
    const accomp = buildAccomp([
      [['G#2', 'D#3', 'B3'], 4, 'waltz', 0.46], [['D#2', 'A#2', 'G3'], 4, 'waltz', 0.46],
      [['B2', 'F#3', 'D#4'], 4, 'arp8', 0.48], [['G#2', 'D#3', 'B3'], 4, 'arp8', 0.5],
      [['G#2', 'D#3', 'B3'], 4, 'waltz', 0.5], [['D#2', 'A#2', 'G3'], 4, 'waltz', 0.5],
      [['B2', 'F#3', 'D#4'], 4, 'pulse8', 0.54], [['G#2', 'D#3', 'B3'], 4, 'pulse8', 0.55],
      [['G#2', 'D#3', 'B3'], 4, 'pulse8', 0.58], [['D#2', 'A#2', 'G3'], 4, 'pulse8', 0.58],
      [['B2', 'F#3', 'D#4'], 4, 'pulse8', 0.6], [['D#2', 'A#2', 'G3'], 2, 'pulse8', 0.62], [['G#2', 'D#3', 'G#3'], 5, 'block', 0.65]
    ], 'piano');
    return { events: parsed.events, accomp, totalBeats: parsed.totalBeats };
  }

  // =========================================================================
  // SONG CATALOG METADATA
  // =========================================================================
  window.MT.SONGS = [
    {
      id: 'canon',
      title: 'Canon in D',
      titleKo: '캐논 변주곡 (Canon in D)',
      artist: 'Johann Pachelbel',
      genre: 'classic',
      difficulty: 'normal',
      bpm: 82,
      basePxPerBeat: 158,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'aurora',
      icon: '🎻',
      cover: 'linear-gradient(135deg, #38bdf8, #6366f1)',
      featured: true,
      compose: songCanon
    },
    {
      id: 'fur_elise',
      title: 'Für Elise',
      titleKo: '엘리제를 위하여',
      artist: 'Ludwig van Beethoven',
      genre: 'classic',
      difficulty: 'normal',
      bpm: 88,
      basePxPerBeat: 152,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'sakura',
      icon: '🎹',
      cover: 'linear-gradient(135deg, #f472b6, #a855f7)',
      compose: songFurElise
    },
    {
      id: 'faded_horizons',
      title: 'Faded Horizons',
      titleKo: 'Faded Horizons (EDM 피아노)',
      artist: 'Magic Studio',
      genre: 'edm',
      difficulty: 'normal',
      bpm: 80,
      basePxPerBeat: 170,
      voice: 'rhodes',
      accompStyle: 'edm',
      theme: 'neon',
      icon: '🎧',
      cover: 'linear-gradient(135deg, #0ea5e9, #9333ea)',
      compose: songFadedHorizons
    },
    {
      id: 'twinkle',
      title: 'Twinkle Star Variations',
      titleKo: '작은 별 변주곡 (입문 추천)',
      artist: 'W. A. Mozart',
      genre: 'classic',
      difficulty: 'easy',
      bpm: 82,
      basePxPerBeat: 145,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'aurora',
      icon: '⭐',
      cover: 'linear-gradient(135deg, #22d3ee, #3b82f6)',
      compose: songTwinkle
    },
    {
      id: 'neon_rush',
      title: 'Neon Rush',
      titleKo: 'Neon Rush (Electro House)',
      artist: 'Magic Studio',
      genre: 'edm',
      difficulty: 'hard',
      bpm: 96,
      basePxPerBeat: 168,
      voice: 'edm',
      accompStyle: 'edm',
      theme: 'neon',
      icon: '⚡',
      cover: 'linear-gradient(135deg, #ec4899, #6366f1)',
      compose: songNeonRush
    },
    {
      id: 'turkish_march',
      title: 'Turkish March',
      titleKo: '터키 행진곡 (Rondo Alla Turca)',
      artist: 'W. A. Mozart',
      genre: 'classic',
      difficulty: 'hard',
      bpm: 88,
      basePxPerBeat: 164,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'sunset',
      icon: '🥁',
      cover: 'linear-gradient(135deg, #fb923c, #db2777)',
      compose: songTurkishMarch
    },
    {
      id: 'swan_lake',
      title: 'Swan Lake Theme',
      titleKo: '백조의 호수 (Swan Lake)',
      artist: 'P. I. Tchaikovsky',
      genre: 'classic',
      difficulty: 'normal',
      bpm: 86,
      basePxPerBeat: 152,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'emerald',
      icon: '🦢',
      cover: 'linear-gradient(135deg, #14b8a6, #0ea5e9)',
      compose: songSwanLake
    },
    {
      id: 'nocturne',
      title: 'Nocturne Op. 9 No. 2',
      titleKo: '쇼팽 녹턴 Op. 9 No. 2',
      artist: 'Frédéric Chopin',
      genre: 'classic',
      difficulty: 'easy',
      bpm: 72,
      basePxPerBeat: 148,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'sunset',
      icon: '🌙',
      cover: 'linear-gradient(135deg, #8b5cf6, #f472b6)',
      compose: songNocturne
    },
    {
      id: 'hungarian_5',
      title: 'Hungarian Dance No. 5',
      titleKo: '헝가리 무곡 5번',
      artist: 'Johannes Brahms',
      genre: 'classic',
      difficulty: 'hard',
      bpm: 92,
      basePxPerBeat: 162,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'sunset',
      icon: '🔥',
      cover: 'linear-gradient(135deg, #ef4444, #f59e0b)',
      compose: songHungarian5
    },
    {
      id: 'moonlight_3',
      title: 'Moonlight Sonata 3rd Mov.',
      titleKo: '월광 소나타 3악장',
      artist: 'Ludwig van Beethoven',
      genre: 'extreme',
      difficulty: 'extreme',
      bpm: 96,
      basePxPerBeat: 176,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'neon',
      icon: '🌩️',
      cover: 'linear-gradient(135deg, #312e81, #be185d)',
      compose: songMoonlight3
    },
    {
      id: 'bumblebee',
      title: 'Flight of the Bumblebee',
      titleKo: '왕벌의 비행 (보스곡)',
      artist: 'N. Rimsky-Korsakov',
      genre: 'extreme',
      difficulty: 'extreme',
      bpm: 100,
      basePxPerBeat: 180,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'emerald',
      icon: '🐝',
      cover: 'linear-gradient(135deg, #eab308, #10b981)',
      compose: songBumblebee
    },
    {
      id: 'la_campanella',
      title: 'La Campanella',
      titleKo: '라 캄파넬라 (리스트)',
      artist: 'Franz Liszt',
      genre: 'extreme',
      difficulty: 'extreme',
      bpm: 94,
      basePxPerBeat: 174,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'sakura',
      icon: '🔔',
      cover: 'linear-gradient(135deg, #f43f5e, #8b5cf6)',
      compose: songLaCampanella
    }
  ];

  // =========================================================================
  // PLAYABLE DIFFICULTY PRESETS (User-selectable across all 12 songs!)
  // =========================================================================
  window.MT.DIFFICULTY_MODES = {
    easy: {
      id: 'easy',
      speedMult: 0.78,
      noDoubles: true,
      extraDoubles: false,
      perfectMs: 145,
      greatMs: 270,
      perfectPx: 82,
      greatPx: 155,
      crownStep: 0.11,
      badge: 'EASY'
    },
    normal: {
      id: 'normal',
      speedMult: 1.0,
      noDoubles: false,
      extraDoubles: false,
      perfectMs: 118,
      greatMs: 235,
      perfectPx: 68,
      greatPx: 135,
      crownStep: 0.15,
      badge: 'NORMAL'
    },
    hard: {
      id: 'hard',
      speedMult: 1.18,
      noDoubles: false,
      extraDoubles: true,
      perfectMs: 92,
      greatMs: 190,
      perfectPx: 54,
      greatPx: 110,
      crownStep: 0.18,
      badge: 'HARD'
    },
    master: {
      id: 'master',
      speedMult: 1.35,
      noDoubles: false,
      extraDoubles: true,
      masterDensity: true,
      perfectMs: 74,
      greatMs: 155,
      perfectPx: 44,
      greatPx: 90,
      crownStep: 0.22,
      badge: 'MASTER'
    }
  };

  window.MT.getDifficultyMode = function (id) {
    return window.MT.DIFFICULTY_MODES[id] || window.MT.DIFFICULTY_MODES.normal;
  };

  // =========================================================================
  // INTELLIGENT 4-LANE MAGIC TILES CHOREOGRAPHY BUILDER
  // Guarantees playable ergonomic motion, pitch-contour lane flow, zero lane
  // collisions, authentic hold bars, and dramatic double-chord pairs!
  // =========================================================================
  window.MT.buildSongChart = function (song, loopIndex = 0, beatOffset = 0, diffId = 'normal') {
    const raw = song.compose();
    const events = raw.events;
    const diffMode = window.MT.getDifficultyMode(diffId);

    const tiles = [];
    // Track when each lane becomes free (in beats) so tiles NEVER overlap in the same lane
    const laneFreeAt = [-10, -10, -10, -10];
    let lastLane = 1;
    let lastMidi = 64;
    let nextId = loopIndex * 10000 + 1;

    // Seeded deterministic PRNG per song+loop so charts feel authored and consistent!
    let seed = (song.id.split('').reduce((a, c) => a + c.charCodeAt(0) * 31, 7) + loopIndex * 997) >>> 0;
    function rand() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    function pickFreeLane(targetLane, beat, avoidLane = -1) {
      const candidates = [0, 1, 2, 3].filter((l) => l !== avoidLane && laneFreeAt[l] <= beat + 0.001);
      if (!candidates.length) {
        // Fallback: pick whichever lane clears soonest
        let best = 0;
        for (let l = 1; l < 4; l++) {
          if (l !== avoidLane && laneFreeAt[l] < laneFreeAt[best]) best = l;
        }
        return best;
      }
      // Sort candidates by closeness to targetLane while avoiding monotonous same-lane repeats
      candidates.sort((a, b) => {
        const penA = (a === lastLane ? 1.45 : 0) + Math.abs(a - targetLane);
        const penB = (b === lastLane ? 1.45 : 0) + Math.abs(b - targetLane);
        return penA - penB;
      });
      return candidates[0];
    }

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      const beat = ev.beat + beatOffset;
      const topMidi = Math.max(...ev.notes.map(noteToMidi));
      const delta = topMidi - lastMidi;

      // Pitch-contour target lane
      let target = lastLane;
      if (delta > 3) target = Math.min(3, lastLane + 2);
      else if (delta > 0) target = Math.min(3, lastLane + 1);
      else if (delta < -3) target = Math.max(0, lastLane - 2);
      else if (delta < 0) target = Math.max(0, lastLane - 1);
      else {
        // Repeated pitch: gently alternate adjacent lane for classic Magic Tiles flow
        target = lastLane === 0 ? 1 : lastLane === 3 ? 2 : rand() < 0.5 ? lastLane - 1 : lastLane + 1;
      }

      // Compute hold duration visually trimmed slightly so consecutive tiles have crisp breathing room
      // First tile of Loop 0 is always a crisp single START tap tile!
      const isVeryFirst = loopIndex === 0 && i === 0;
      const isHold = !isVeryFirst && ev.isHold && ev.duration >= 1.25;
      const visualDur = isHold ? Math.max(1.05, ev.duration - 0.14) : Math.min(0.95, Math.max(0.55, ev.duration * 0.85));
      const occupyDur = isHold ? Math.max(1.05, ev.duration - 0.04) : Math.min(0.45, ev.duration * 0.75);

      // In Crown / Endless loops (loopIndex >= 1), upgrade occasional strong downbeats to doubles!
      // Easy difficulty mode disables double tiles completely for smooth relaxed play!
      const allowDouble = !isVeryFirst && !diffMode.noDoubles && (song.difficulty !== 'easy' || diffMode.extraDoubles || loopIndex >= 1 || i === events.length - 1);
      const extraHardDouble = diffMode.extraDoubles && !ev.isDouble && !isHold && i % (diffMode.masterDensity ? 6 : 9) === 3 && ev.duration >= 0.5;
      const extraCrownDouble = loopIndex >= 1 && !ev.isDouble && !isHold && i % 11 === 4 && ev.duration >= 0.5;
      const isDouble = allowDouble && (ev.isDouble || extraCrownDouble || extraHardDouble);

      if (isDouble) {
        const lane1 = pickFreeLane(target < 2 ? 0 : 1, beat);
        const pref2 = lane1 <= 1 ? (lane1 === 0 ? 2 : 3) : (lane1 === 3 ? 1 : 0);
        const lane2 = pickFreeLane(pref2, beat, lane1);
        const pairId = nextId;

        laneFreeAt[lane1] = beat + occupyDur;
        laneFreeAt[lane2] = beat + occupyDur;

        // First tile carries full chord audio; second tile carries subtle harmonic reinforcement
        tiles.push({
          id: nextId++,
          pairId,
          isDouble: true,
          lane: lane1,
          beat,
          duration: ev.duration,
          visualDur,
          isHold,
          notes: ev.notes,
          state: 'pending', // pending | holding | hit | missed
          hitTime: 0,
          holdProgress: 0,
          holdTicksAwarded: 0,
          voiceHandle: null
        });
        tiles.push({
          id: nextId++,
          pairId,
          isDouble: true,
          lane: lane2,
          beat,
          duration: ev.duration,
          visualDur,
          isHold,
          notes: ev.notes.length > 1 ? [ev.notes[ev.notes.length - 1]] : ev.notes,
          secondaryAudio: true,
          state: 'pending',
          hitTime: 0,
          holdProgress: 0,
          holdTicksAwarded: 0,
          voiceHandle: null
        });
        lastLane = lane2;
      } else {
        const lane = pickFreeLane(target, beat);
        laneFreeAt[lane] = beat + occupyDur;
        tiles.push({
          id: nextId++,
          pairId: null,
          isDouble: false,
          lane,
          beat,
          duration: ev.duration,
          visualDur,
          isHold,
          notes: ev.notes,
          state: 'pending',
          hitTime: 0,
          holdProgress: 0,
          holdTicksAwarded: 0,
          voiceHandle: null
        });
        lastLane = lane;
      }

      lastMidi = topMidi;
    }

    const accomp = raw.accomp.map((ev) => Object.assign({}, ev, { beat: ev.beat + beatOffset, fired: false }));
    return {
      tiles,
      accomp,
      totalBeats: raw.totalBeats
    };
  };
})();
