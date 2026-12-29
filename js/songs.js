// 12 songs (melody, left-hand harmony, drum grooves) and the 4-lane chart builder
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

  // 2. Canon in D (Pachelbel): the first-violin line of the original score at half speed
  // (one bass note = 2 beats). Theme, both eighth-note variations, then the famous fast one.
  function songCanon() {
    const theme = ['F#5', 'E5', 'D5', 'C#5', 'B4', 'A4', 'B4', 'C#5'].map((n) => [n, 2, 'h']);
    // The two eighth-note variations sound an octave up, clear of the left hand
    const eighths = [
      'D5', 'F#5', 'A5', 'G5', 'F#5', 'D5', 'F#5', 'E5', 'D5', 'B4', 'D5', 'A5', 'G5', 'B5', 'A5', 'G5',
      'F#5', 'D5', 'E5', 'C#6', 'D6', 'F#6', 'A6', 'A5', 'B5', 'G5', 'A5', 'F#5', 'D5', 'D6'
    ].map((n) => [n, 1]);
    const sigh = [['D6', 1.5, 't'], ['C#6', 0.5]];
    // Each row: long-short-short twice, then a run of eight
    const fast = [
      ['A5', 'F#5', 'G5', 'A5', 'F#5', 'G5', 'A5', 'A4', 'B4', 'C#5', 'D5', 'E5', 'F#5', 'G5'],
      ['F#5', 'D5', 'E5', 'F#5', 'F#4', 'G4', 'A4', 'B4', 'A4', 'G4', 'A4', 'F#4', 'G4', 'A4'],
      ['G4', 'B4', 'A4', 'G4', 'F#4', 'E4', 'F#4', 'E4', 'D4', 'E4', 'F#4', 'G4', 'A4', 'B4'],
      ['G4', 'B4', 'A4', 'B4', 'C#5', 'D5', 'A4', 'B4', 'C#5', 'D5', 'E5', 'F#5', 'G5', 'A5']
    ].flatMap((row) => row.map((n, k) => [n, k === 0 || k === 3 ? 0.5 : 0.25]));

    const parsed = parseMelody([...theme, ...eighths, ...sigh, ...fast, [['A4', 'D5', 'F#5'], 2, 'hd']]);

    // Left hand: root, fifth, octave, tenth over the ground bass D A B F# G D G A
    const ground = (vel) => [
      ['D2', 'A2', 'D3', 'F#3'], ['A2', 'E3', 'A3', 'C#4'], ['B2', 'F#3', 'B3', 'D4'], ['F#2', 'C#3', 'F#3', 'A3'],
      ['G2', 'D3', 'G3', 'B3'], ['D2', 'A2', 'D3', 'F#3'], ['G2', 'D3', 'G3', 'B3'], ['A2', 'E3', 'A3', 'C#4']
    ].map((chord) => [chord, 2, 'arp8', vel]);
    const accomp = buildAccomp([
      ...ground(0.4), ...ground(0.44), ...ground(0.44), ...ground(0.46),
      [['D2', 'A2', 'D3', 'F#3'], 2, 'block']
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
      previewBeat: 48,
      foldQuick: true, // the fast variation is tapped in pairs below Master
      title: 'Canon in D',
      titleKo: '캐논 변주곡 (Canon in D)',
      artist: 'Johann Pachelbel',
      genre: 'classic',
      difficulty: 'normal',
      bpm: 82,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'aurora',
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
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'sakura',
      compose: songFurElise
    },
    {
      id: 'faded_horizons',
      previewBeat: 28,
      title: 'Faded Horizons',
      titleKo: 'Faded Horizons (EDM 피아노)',
      artist: 'Magic Studio',
      genre: 'edm',
      difficulty: 'normal',
      bpm: 80,
      voice: 'rhodes',
      accompStyle: 'edm',
      theme: 'neon',
      compose: songFadedHorizons
    },
    {
      id: 'twinkle',
      previewBeat: 48,
      title: 'Twinkle Star Variations',
      titleKo: '작은 별 변주곡 (입문 추천)',
      artist: 'W. A. Mozart',
      genre: 'classic',
      difficulty: 'easy',
      bpm: 82,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'aurora',
      compose: songTwinkle
    },
    {
      id: 'neon_rush',
      previewBeat: 28,
      title: 'Neon Rush',
      titleKo: 'Neon Rush (Electro House)',
      artist: 'Magic Studio',
      genre: 'edm',
      difficulty: 'hard',
      bpm: 96,
      voice: 'edm',
      accompStyle: 'edm',
      theme: 'neon',
      compose: songNeonRush
    },
    {
      id: 'turkish_march',
      previewBeat: 42,
      title: 'Turkish March',
      titleKo: '터키 행진곡 (Rondo Alla Turca)',
      artist: 'W. A. Mozart',
      genre: 'classic',
      difficulty: 'hard',
      bpm: 88,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'sunset',
      compose: songTurkishMarch
    },
    {
      id: 'swan_lake',
      previewBeat: 32,
      title: 'Swan Lake Theme',
      titleKo: '백조의 호수 (Swan Lake)',
      artist: 'P. I. Tchaikovsky',
      genre: 'classic',
      difficulty: 'normal',
      bpm: 86,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'emerald',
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
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'sunset',
      compose: songNocturne
    },
    {
      id: 'hungarian_5',
      previewBeat: 32,
      title: 'Hungarian Dance No. 5',
      titleKo: '헝가리 무곡 5번',
      artist: 'Johannes Brahms',
      genre: 'classic',
      difficulty: 'hard',
      bpm: 92,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'sunset',
      compose: songHungarian5
    },
    {
      id: 'moonlight_3',
      previewBeat: 16,
      title: 'Moonlight Sonata 3rd Mov.',
      titleKo: '월광 소나타 3악장',
      artist: 'Ludwig van Beethoven',
      genre: 'extreme',
      difficulty: 'extreme',
      bpm: 96,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'neon',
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
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'emerald',
      compose: songBumblebee
    },
    {
      id: 'la_campanella',
      previewBeat: 16,
      title: 'La Campanella',
      titleKo: '라 캄파넬라 (리스트)',
      artist: 'Franz Liszt',
      genre: 'extreme',
      difficulty: 'extreme',
      bpm: 94,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'sakura',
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
      foldQuick: true,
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
  // CHART BUILDER
  // Follows the melodic contour across four lanes. Two rules keep it readable: a tile never
  // shares a lane with the tile before it, and `gap` (beats until the next tile) caps the
  // drawn height, so no two tiles can ever overlap on screen.
  // =========================================================================

  /** Smallest note value the song is really built from: sets scroll distance per beat. */
  function rowBeatsOf(events) {
    const quick = events.filter((e, i) => i > 0 && e.beat - events[i - 1].beat <= 0.26).length;
    return quick / events.length >= 0.3 ? 0.25 : 0.5;
  }

  /** Notes faster than an eighth are played automatically by the tile before them (Easy, and songs with foldQuick). */
  function foldQuickNotes(events) {
    const out = [];
    for (const e of events) {
      const prev = out[out.length - 1];
      if (prev && !e.isHold && e.beat - prev.beat < 0.49) {
        prev.follow.push({ dt: e.beat - prev.beat, notes: e.notes, duration: e.duration });
      } else {
        out.push(Object.assign({ follow: [] }, e));
      }
    }
    return out;
  }

  window.MT.buildSongChart = function (song, loopIndex = 0, beatOffset = 0, diffId = 'normal') {
    const raw = song.compose();
    const mode = window.MT.getDifficultyMode(diffId);
    const fold = mode.foldQuick || (song.foldQuick && mode.id !== 'master');
    const events = fold ? foldQuickNotes(raw.events) : raw.events;

    // Seeded per song and loop so every chart is reproducible
    let seed = (song.id.split('').reduce((a, c) => a + c.charCodeAt(0) * 31, 7) + loopIndex * 997) >>> 0;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const tiles = [];
    let nextId = loopIndex * 10000 + 1;
    let busy = [];        // lanes used by the previous event
    let lastLane = 1;
    let lastMidi = null;
    const history = [];

    function pickSingle(midi) {
      const delta = lastMidi === null ? 1 : midi - lastMidi;
      let target;
      if (delta === 0) target = lastLane + 2;                                  // repeated note: switch hands
      else target = lastLane + Math.sign(delta) * (Math.abs(delta) > 7 ? 2 : 1); // runs climb like stairs
      target = (target + 4) % 4;
      // Break up long two-lane trills
      const recent = history.slice(-8);
      if (recent.length === 8 && new Set(recent).size <= 2) {
        const fresh = [0, 1, 2, 3].filter((l) => !recent.includes(l));
        target = fresh[Math.floor(rand() * fresh.length)];
      }
      if (!busy.includes(target)) return target;
      return [0, 1, 2, 3]
        .filter((l) => !busy.includes(l))
        .sort((a, b) => Math.abs(a - target) - Math.abs(b - target))[0];
    }

    function pickPair() {
      const pairs = [[0, 2], [1, 3], [0, 3], [1, 2]].filter((p) => !p.some((l) => busy.includes(l)));
      return pairs[Math.floor(rand() * pairs.length)];
    }

    events.forEach((ev, i) => {
      const beat = ev.beat + beatOffset;
      const nextBeat = i + 1 < events.length ? events[i + 1].beat : raw.totalBeats + 2;
      const gap = nextBeat - ev.beat;
      const midis = ev.notes.map(noteToMidi);
      const top = Math.max(...midis);
      const isFirst = loopIndex === 0 && i === 0; // the START tile is always a plain tap
      const isHold = !isFirst && ev.isHold && ev.duration >= 1.25 && gap >= 1.25;

      const roomy = !ev.isDouble && !isHold && gap >= 0.5;
      const extra = roomy && (
        (mode.extraDoubles && i % (mode.masterDensity ? 6 : 9) === 3) || (loopIndex >= 1 && i % 11 === 4)
      );
      const allowed = !isFirst && !mode.noDoubles &&
        (song.difficulty !== 'easy' || mode.extraDoubles || loopIndex >= 1 || i === events.length - 1);
      const isDouble = allowed && (ev.isDouble || extra);

      const base = {
        beat,
        gap,
        duration: ev.duration,
        visualDur: isHold ? Math.min(ev.duration, gap) - 0.12 : 0,
        isHold,
        isDouble,
        pairId: isDouble ? nextId : null,
        follow: ev.follow || [],
        state: 'pending', // pending | holding | hit | missed
        holdProgress: 0,
        holdTicksAwarded: 0,
        voiceHandle: null
      };

      if (isDouble) {
        const [a, b] = pickPair();
        // Split the chord between the hands; a lone note is doubled an octave down
        const sorted = midis.slice().sort((x, y) => x - y);
        const low = sorted.length > 1 ? sorted.slice(0, -1) : [sorted[0] - 12];
        tiles.push(Object.assign({}, base, { id: nextId++, lane: a, notes: low, follow: [] }));
        tiles.push(Object.assign({}, base, { id: nextId++, lane: b, notes: [top] }));
        busy = [a, b];
        lastLane = lastMidi !== null && top < lastMidi ? a : b;
      } else {
        const lane = pickSingle(top);
        tiles.push(Object.assign({}, base, { id: nextId++, lane, notes: ev.notes }));
        busy = [lane];
        lastLane = lane;
      }
      history.push(lastLane);
      lastMidi = top;
    });

    // Mirror every other endless loop so repeats feel fresh
    if (loopIndex % 2 === 1) tiles.forEach((t) => { t.lane = 3 - t.lane; });

    // Without drums the left hand belongs to the tile it sits under and starts when that tile is
    // tapped, so both hands always land together. With drums the backing stays on the clock.
    const accomp = raw.accomp
      .map((ev) => Object.assign({}, ev, { beat: ev.beat + beatOffset, tileBeat: null, tileFrac: 0 }))
      .sort((a, b) => a.beat - b.beat);
    if (!accomp.some((ev) => ev.drum)) {
      let k = -1;
      for (const ev of accomp) {
        while (k + 1 < tiles.length && tiles[k + 1].beat <= ev.beat + 0.001) k++;
        if (k < 0) {
          ev.tileFrac = 1; // a pickup before the first tile keeps the player's usual timing
          continue;
        }
        const from = tiles[k].beat;
        const to = k + 1 < tiles.length ? tiles[k + 1].beat : beatOffset + raw.totalBeats + 2;
        ev.tileBeat = from;
        ev.tileFrac = (ev.beat - from) / (to - from); // 0 = with this tile, towards 1 = at the next
      }
    }

    return {
      tiles,
      accomp,
      totalBeats: raw.totalBeats,
      rowBeats: rowBeatsOf(events)
    };
  };
})();
