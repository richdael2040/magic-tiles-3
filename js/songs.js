// 16 songs (melody, left-hand harmony, drum grooves) and the 4-lane chart builder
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
   * patternType: 'block', 'pulse8', 'edm_drop'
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
      } else if (pattern === 'pulse8') {
        const steps = Math.max(1, Math.round(dur * 2));
        for (let i = 0; i < steps; i++) {
          out.push({ beat: beat + i * 0.5, duration: 0.44, notes: i === 0 ? notes : [notes[0]], style, vel: vel * (i === 0 ? 1.1 : 0.72) });
        }
      } else if (pattern === 'edm_drop') {
        out.push({ beat, duration: Math.max(0.5, dur - 0.08), notes, style: 'edm', vel: vel * 1.05 });
      }
      beat += dur;
    }
    return out;
  }

  /**
   * Reads a line of notes such as "E5/.5 D#5 C5+E5!/1 -".
   * "/" gives the length in beats and stays until it changes, "+" joins a chord, "-" is a rest and
   * a trailing "!" makes the chord a double tile.
   */
  function line(text) {
    let dur = 1;
    return text.trim().split(/\s+/).map((token) => {
      const [head, length] = token.split('/');
      if (length) dur = Number(length);
      if (head === '-') return [null, dur];
      const isDouble = head.endsWith('!');
      return [(isDouble ? head.slice(0, -1) : head).split('+'), dur, isDouble ? 'd' : ''];
    });
  }

  /**
   * The left hand, or an inner voice, written as a line of notes. With `pedal`, everything rings on
   * until the pedal changes: every `pedal` beats, counted from `from`.
   */
  function under(text, { vel = 0.42, pedal = 0, from = 0 } = {}) {
    return parseMelody(line(text)).events.map((e) => {
      if (!pedal) return { beat: e.beat, duration: e.duration, notes: e.notes, style: 'piano', vel };
      const change = from + (Math.floor((e.beat - from + 0.01) / pedal) + 1) * pedal;
      const leads = change - e.beat > pedal - 0.02;
      return {
        beat: e.beat,
        duration: Math.max(e.duration, change - e.beat),
        notes: e.notes,
        style: 'piano',
        vel: vel * (leads ? 1.12 : 0.88)
      };
    });
  }

  /** A song from its right hand (the tiles) and everything that plays under it. */
  function piece(right, ...parts) {
    const { events, totalBeats } = parseMelody(line(right));
    return { events, accomp: parts.flat(), totalBeats };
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

  // 1. Ah vous dirai-je, Maman, K. 265 (Mozart): the theme, then the first half of Variation I twice, as printed
  function songTwinkle() {
    const theme = 'C5/1 C5 G5 G5 A5 A5 G5/2 F5/1 F5 E5 E5 D5 D5/.75 E5/.25 C5/2';
    const middle = 'G5/1 G5 F5 F5 E5 E5 D5/2';
    const variation = `
      D5/.25 C5 B4 C5 B4 C5 B4 C5 A5 G5 F#5 G5 F#5 G5 F#5 G5 G#5 A5 C6 B5 D6 C6 B5 A5
      A5 G5 E6 D6 C6 B5 A5 G5 G5 F5 D6 C6 B5 A5 G5 F5 F5 E5 C6 B5 A5 G5 F5 E5
      D5/.5 A5 G5 B4 C5/2`;
    const bass = 'C3/1 C4 E4 C4 F4 C4 E4 C4 D4 B3 C4 A3 F3 G3 C3/2';
    const middleBass = 'E4/1 G3 D4 G3 C4 G3 B3 G3';
    return piece(
      [theme, middle, middle, theme, variation, variation].join(' '),
      under([bass, middleBass, middleBass, bass, bass, bass].join(' '), { vel: 0.44, pedal: 1 })
    );
  }

  // Canon in D. Player-supplied solo harpsichord part, reduced for piano.
  // One row per printed bar, one game beat per eighth. The second line is the
  // quieter counterpoint. Bar 21 spans two pages, and the final chord is bar 57.
  const ground = ['D4/2 A3 B3 F#3', 'G3/2 D3 G3 A3'];
  const theme = ['F#5/2 E5 D5 C#5', 'B4/2 A4 B4 C#5'];
  const answer = ['D5/2 C#5 B4 A4', 'G4/2 F#4 G4 E4'];
  const running = ['D4/1 F#4 A4 G4 F#4 D4 F#4 E4', 'D4 B3 D4 A4 G4 B4 A4 G4'];
  const fast = [
    'A5/.5 F#5/.25 G5 A5/.5 F#5/.25 G5 A5 A4 B4 C#5 D5 E5 F#5 G5 F#5/.5 D5/.25 E5 F#5/.5 F#4/.25 G4 A4 B4 A4 G4 A4 F#4 G4 A4',
    'G4/.5 B4/.25 A4 G4/.5 F#4/.25 E4 F#4 E4 D4 E4 F#4 G4 A4 B4 G4/.5 B4/.25 A4 B4/.5 C#5/.25 D5 A4 B4 C#5 D5 E5 F#5 G5 A5'
  ];
  const canonBars = [
    [ground[0]], [ground[1]], [theme[0]], [theme[1]],
    [answer[0], theme[0]], [answer[1], theme[1]],
    [running[0], answer[0]], [running[1], answer[1]],
    ['F#4 F#4 A4 C#5 D5 F#5 A5 A4', 'D4 D4 E4 G4 F#4 D4 F#4 E4'],
    ['B4 G4 A4 A4 G4 B4 D5/1.5 C#5/.5', 'D4 B3 D4 F#4 G4 B4 A4 G4'],
    // 11–18
    ['D5/.5 C#5 D5 D4 E4 A4 C#5 F#4 D5 D5 F#5 B4 A5 F#5 A5 B5', 'F#4 D4 C#4 E4 D4 C#5 C#5 A4'],
    ['G5/.5 F#5 E5 G5 F#5 E5 D5 C#5 B4 A4 D5/1 D5/1.5 C#5/.5', 'B4 G4 A4 F#4 D4 G4/.5 F#4 E4 G4 F#4 E4'],
    ['D4/.5 E4 F#4 G4 A4 E4 A4 G4 F#4 B4 A4 G4 A4 G4 F#4 E4', 'D5/.5 C#5 D5 D4 C#4 A4 E4 - D4 D5 C#5 B4 C#5 F#5 A5 B5'],
    ['D4/.5 B3 B4 C#5 D5 C#5 B4 A4 G4 F#4 E4 F#4 E4 G4 F#4 E4', 'G5/.5 F#5 E5 G5 F#5 E5 D5 C#5 B4 A4 G4 B4 A4 B4 A4 G4'],
    ['D4/.5 E4 F#4 G4 A4 E4 A4 G4 F#4 B4 A4 G4 A4 G4 F#4 E4', 'F#4 F#5 E5/2 -/1 D5 F#5/2'],
    ['D4/.5 B3 B4 C#5 D5 C#5 B4 A4 G4 F#4 E4 B4 A4 B4 A4 G4', 'B5/2 A5 B5 C#6'],
    ['D6 F#5 E5/2 -/1 D5 F#5/2', 'F#4 D5 C#5/2 -/1 B4 D5/2'],
    ['B5/2 A5 B5 C#6', 'D5/3 D5/1 D5 G5 E5 A5'],
    [fast[0], 'D6 D5 C#5/2 -/1 B4 D5/2'],
    [fast[1], 'D5/3 D5/1 D5 G5 E5 A5'],
    // 21–24. The echo repeats the previous two bars under the moving thirds.
    ['F#5/.5 D5/.25 E5 F#5/.5 D5/.25 E5 F#5 F#4 G4 A4 B4 C#5 D5 E5 D5/.5 B4/.25 C#5 D5/.5 D4/.25 E4 F#4 G4 F#4 E4 F#4 D4 E4 F#4', fast[0]],
    ['B4/.5 D5/.25 C#5 B4/.5 A4/.25 G4 A4 G4 F#4 G4 A4 B4 C#5 D5 B4/.5 D5/.25 C#5 D5/.5 C#5/.25 D5 C#5 D5 E5 D5 E5 F#5 G5 A5', fast[1]],
    ['F#5/.5 D5/.25 E5 F#5/.5 E5/.25 D5 E5 C#5 D5 E5 F#5 E5 D5 C#5 D5/.5 B4/.25 C#5 D5/.5 D4/.25 E4 F#4 G4 F#4 E4 F#4 D5 C#5 D5', 'D5 - C#5 - B4 - D5 -'],
    ['B4/.5 D5/.25 C#5 B4/.5 A4/.25 G4 A4 G4 F#4 G4 A4 B4 C#5 D5 B4/.5 D5/.25 C#5 D5/.5 C#5/.25 B4 C#5 D5 E5 D5 C#5 D5 B4 C#5', 'D4 - D4 - D4 - E4 -'],
    ['D5 A4 C#5 A4 B4 F#4 D5 A4'],
    ['D4 G4 D4 F#4 D4 G4 E4 E5'],
    ['F#5/.5 F#4 G4 F#4 E4 E5 F#5 E5 D5 F#4 D4 B4 A4 B3 A3 B3', '- A4 - A4 - F#4 - A4'],
    ['C#4/.5 B4 C#5 B4 A4 B3 A3 B3 C#4 B4 A4 B4 C#5 C#4 B3 C#4', '- G4 - F#4 - G4 - E5'],
    ['F#5/.5 D5 E5 D5 C#5 E5 F#5 E5 D5 B4 A4 B4 C#5 C#4 F#4 E4', 'D4/.5 F#4 G4 F#4 E4 C#4 D4 C#4 B3 F#4 D4 B3 A4 B3 A3 B3'],
    ['D4/.5 D5 E5 G5 F#5 F#4 A4 F#5 D5 G5 F#5 G5 E5 A4 G4 A4', 'B3/.5 B4 C#5 B4 A4 B3 A3 B3 B3 B4 A4 B4 C#5 C#4 B3 C#4'],
    ['F#4/.5 D5 E5 D5 C#5 A4 A4 A4 F#4 B4 A4 B4 C#5 F#4 A4 A4', 'D4/.5 A4 A4 A4 A4 C#4 D4 C#4 B3 F#4 F#4 F#4 A4 C#4 F#4 E4'],
    ['G4/.5 D5 E5 G5 F#5 D5 D5 F#5 D5 G5 F#5 G5 E5 A4 E5 C#5', 'D4/.5 G4 G4 D5 D5 F#4 A4 D5 B4 D5 B4 B4 A4 A4 G4 A4'],
    // 33–40
    ['F#4/.5 A4 A4 A4 A4 A4 A4 A4 F#4 F#4 F#4 F#4 F#4 F#4 A4 A4', 'A4/.5 F#5 F#5 F#5 E5 E5 E5 E5 D5 D5 D5 D5 A5 A5 A5 A5'],
    ['G4/.5 G4 G4 D5 D5 D5 D5 D5 D5 D5 B4 B4 A4 C#5 E5 C#5', 'B5/.5 B5 B5 B5 A5 A5 A5 A5 B5 B5 B5 B5 C#6 A4 C#5 C#5'],
    ['A4/.5 D4/.25 E4 F#4/.5 D4 C#4 A4/.25 B4 D5/.5 C#5 B4 B3/.25 C#4 D4/.5 B3 C#4 A4/.25 G4 F#4/.5 E4', 'D5/.5 F#5 F#5 F#5 E5 E5 E5 E5 D5 D5 D5 D5 A5 A5 A5 A5'],
    ['D4/.5 G4/.25 F#4 E4/.5 G4 F#4 D4/.25 E4 F#4/.5 A4 G4 B4/.25 A4 G4/.5 F#4 E4 A4/.25 G4 F#4/.5 E4', 'B5/.5 B5 B5 B5 A5 A5 A5 A5 B5 B5 B5 B5 C#6 C#5 C#5 C#5'],
    ['D5/.5 D5/.25 C#5 D5/.5 F#4 A4 C#5/.25 D5 E5/.5 C#5 B4 D5/.25 E5 F#5/.5 D5 F#5 F#5/.25 E5 D5/.5 C#5', 'D4/.5 D4/.25 E4 F#4/.5 D4 C#4 A4/.25 B4 C#5/.5 A4 F#4 B3/.25 C#4 D4/.5 B3 C#4 A4/.25 G4 F#4/.5 E4'],
    ['B4/.5 B4/.25 A4 B4/.5 C#5 D5 F#5/.25 E5 D5/.5 F#5 G5 D5/.25 C#5 B4/.5 B4 A4 A4/.25 G4 A4/.5 A4', 'D4/.5 G4/.25 F#4 E4/.5 G4 F#4 D4/.25 E4 F#4/.5 A4 G4 B4/.25 A4 G4/.5 F#4 E4 E4/.25 G4 F#4/.5 E4'],
    ['A4/.5 D5/.25 C#5 D5/.5 F#4 A4 A4/.25 B4 C#5/.5 A4 F#4 D5/.25 E5 F#5/.5 D5 F#5 F#5/.25 E5 D5/.5 C#5', 'D4/2 -/1 A4 D4/2 -/1 A4'],
    ['B4/.5 B4/.25 A4 B4/.5 C#5 D5 F#5/.25 E5 D5/.5 F#5 G5 D5/.25 C#5 B4/.5 B4 A4 E4 A4 A4', 'G4/2 A4 G4/1 D4 D4/1.5 C#4/.5'],
    // 41–57
    ['D4 D5 C#5 A4 B4/2 A4/1 A4', 'A4/2 -/2 D4/2 -/2'],
    ['G4/1.5 E4/.5 A4/2 B4/1 D4 E4/1.5 E4/.5', 'D4/2 F#4 G4 -/1 D4/.5 C#4'],
    ['F#4/1.5 F#5/.5 F#5 G5 F#5 E5 D5/1.5 D5/.5 D5 E5 D5 C#5', 'D4 D5 C#5/2 B4 A4'],
    ['B4/2 D5 D5/.5 C5 B4 C5 A4/1.5 A4/.5', 'D4/1.5 E4/.5 F#4/2 B4 E4/1.5 E4/.5'],
    ['A4/1.5 A5/.5 A5 B5 A5 G5 F#5/1.5 F#5/.5 F#5 G5 F#5 E5', 'F#4/1.5 F#5/.5 F#5 G5 F#5 E5 D5/1.5 D5/.5 D5 E5 D5 C#5'],
    ['D5/.5 C5 B4 C5 D5/1.5 A4/.5 D5 C5 D5 C5 C5/1.5 C5/.5', 'B4/2 A4 G4 A4'],
    ['D5/1.5 A5/.5 A5 B5 A5 G5 F#5/1.5 F#5/.5 F#5 G5 F#5 E5', 'A4 D5/2 C#5 B4 A4/1'],
    ['D5/.5 C5 B4 C5 A4/1.5 A4/.5 G4/1 D5 C5/1.5 C5/.5', 'A4 B4 F#4 E4 - E4 E4/2'],
    ['D5 F#5/2 E5/1 D5 D6/2 C#6/1', 'F#4 D5/2 C#5 B4/1 - A4/2'],
    ['B5/2 D6/1 A5 B5/2 A5', '- G4 - F#4/2.5 E4/.5 E4/2'],
    ['A5 F#5/2 E5/1 D5 D6 C#6/2', 'F#4/2 A4/1 G4 F#4 - F#5/1.5 E5/.5'],
    ['B5/2 D6/1 A5 B5/2 A5', 'D5/3 D5/1 D5/2 C#5'],
    ['A5/2 A4/1.5 G4/.5 B4/2 F#5/1.5 E5/.5', 'D5 D4 C#4 C#5 F#4 B3 A3 A4'],
    ['D5 G5 F#5 D5 D5 B4 C#5 E5', 'G4/3 F#4/1 E4/2 E4'],
    ['F#5 F#4 E4 E5 D5 D4 C#4 C#5', 'D5 D4 C#4 C#5 B4 B3 A3 A4'],
    ['B4 B5 A5 A4 G4/1.5 E5/.5 D5/1 C#5', 'G4 G5 F#5 F#4 E4 B4 E4 A4'],
    ['F#4+D5/8']
  ];

  function songCanon() {
    const events = [], accomp = [];
    canonBars.forEach(([melody, inner], i) => {
      const start = i * 8;
      const bar = parseMelody(line(melody), start);
      if (bar.totalBeats !== start + 8) throw new Error('Canon bar ' + (i + 1));
      events.push(...bar.events);
      // The first two bars belong to the player's left hand. Do not double
      // unisons when the two voices meet or cross later on.
      const sounding = new Map(bar.events.map(e => [e.beat, new Set(e.notes)]));
      function addPart(text, vel) {
        for (const e of under(text, { vel })) {
          e.beat += start;
          const notes = sounding.get(e.beat) || new Set();
          e.notes = e.notes.filter(n => !notes.has(n));
          if (!e.notes.length) continue;
          e.notes.forEach(n => notes.add(n));
          sounding.set(e.beat, notes);
          accomp.push(e);
        }
      }
      if (i >= 2) {
        let bass = ground[i % 2];
        if (i === 8) bass = 'D4 - A3/2 B3 F#3';
        if (i === 10) bass = 'D4/1.5 -/.5 A3/2 B3 F#3';
        if (i === 36) bass = 'D4/.5 D4/1 -/.5 A3/2 B3/.5 B3/1 -/.5 F#3/2';
        if (i === 52 || i === 54) bass = 'D4 - A3/2 B3/1 - F#3/2';
        if (i === 56) bass = 'D3+D4/8';
        addPart(bass, 0.57);
      }
      if (inner) addPart(inner, 0.43);
    });
    return { events, accomp, totalBeats: canonBars.length * 8 };
  }

  // A shorter piano selection with the ground broken into chords. Keep the
  // answer to the opening phrase and let the low violin line stay in register.
  function songCanonPiano() {
    const bass = `
      D2/.5 A2 D3 F#3 A1 E2 A2 C#3 B1 F#2 B2 D3 F#2 C#3 F#3 A3
      G2 D3 G3 B3 D2 A2 D3 F#3 G2 D3 G3 B3 A1 E2 A2 C#3`;
    const right = [
      ...theme, ...answer, ...running,
      'F#4 D4 E4 C#5 D5 F#5 A5 A4', 'B4 G4 A4 F#4 D4 D5 D5/1.5 C#5/.5',
      ...fast, 'F#5/1 F#4 E4 E5 D5 D4 C#4 C#5', canonBars[55][0],
      'F#4+D5/4'
    ];
    return piece(right.join(' '), under([...Array(6).fill(bass), 'D2+A2+D3/4'].join(' '),
      { vel: 0.42, pedal: 2 }));
  }

  // “We Are All Friends” — only the eight bars in the supplied violin/piano
  // excerpt. The E in bar 3 ties over the entire fourth bar. The violins enter
  // in bar 5; merge each tie into one attack, including the second violin.
  function songFriendsEnding() {
    const lead = `
      G4+B4/1 C#5/.5 D5 - C#5 D5/1
      F#4+A4/1 C#5/.5 D5 - C#5 D5/1
      A4/.5 B4 C#5 D5 C#5 D5/1 E5/4.5
      F#4/.5 A4 A4 A4/1 F#4/.5 A4/1
      F#4/.5 A4 A4 A4/1 B4/.5 A4/1
      D5/.5 D5 D5 - D5 D5 D5 -
      D5 B4 B4 B4/1 A4/.5 B4/1`;
    const bass = `
      G3+D4/1 -/3 D3+A3/1 -/3
      A2+C#3+E3/1 - A2/.5 B2/1 C#3/1 A3/.5 A3 A3 A3/2
      D2+D3/1 -/3 C#2+C#3/1 -/3 C2+C3/1 -/3 B1+B2/1 -/3`;
    const chords = `
      -/16 -/1 D4+F#4+A4/2 D4+F#4+A4/1
      -/1 C#4+F#4+A4/2 C#4+F#4+A4/1
      -/1 D4+F#4+A4/2 D4+F#4+A4/1
      -/1 B3+D4+G4/2 B3+D4+G4/1`;
    const violin = `
      -/16 D4/1 -/.5 D4/1 D4/.5 F#4/1
      C#4/1 -/.5 C#4/1 E4/.5 F#4/1
      A4/.5 A4 A4 - F#4 F#4 F#4 -
      B4 G4 G4 G4/1 F#4/.5 G4/1`;
    // Keep the score intact on every pass. Switch which part the tiles play
    // without starting a new lap or speeding up between repeats.
    const parts = { lead, bass, chords, violin };
    const passes = [
      { solo: 'lead',   fill: false, volume: 1 },
      { solo: 'violin', fill: true,  volume: 0.94 },
      { solo: 'piano',  fill: false, volume: 0.88 },
      { solo: 'lead',   fill: true,  volume: 1.1 }
    ];
    const levels = { lead: 0.76, bass: 0.51, chords: 0.38, violin: 0.47 };
    const events = [], accomp = [];
    const beats = 8 * 4;
    for (const [part, text] of Object.entries(parts)) {
      const notes = parseMelody(line(text)).events;
      passes.forEach(({ solo, fill, volume }, i) => {
        for (const e of notes) {
          const beat = i * beats + e.beat;
          // On alternate passes play the left-hand fill under the tied E.
          let playable;
          if (e.beat < 16) playable = part === (fill && e.beat >= 11.5 ? 'bass' : 'lead');
          else if (solo === 'piano') playable = part === 'bass' || part === 'chords';
          else playable = part === solo;
          if (playable) events.push({ ...e, beat });
          else accomp.push({ beat, duration: e.duration, notes: e.notes, style: 'piano', vel: levels[part] * volume });
        }
      });
    }
    events.sort((a, b) => a.beat - b.beat);
    return { events, accomp, totalBeats: beats * passes.length };
  }
  // 3. Für Elise, WoO 59 (Beethoven): the whole first part, one sixteenth = half a beat
  function songFurElise() {
    const right = `
      E5/.5 D#5 E5 D#5 E5 B4 D5 C5 A4/1.5 C4/.5 E4 A4 B4/1.5 E4/.5 G#4 B4 C5/1.5 E4/.5 E5 D#5 E5 D#5 E5 B4 D5
      C5 A4/1.5 C4/.5 E4 A4 B4/1.5 E4/.5 C5 B4 A4/2 A4/1.5 B4/.5 C5 D5 E5/1.5 G4/.5 F5 E5 D5/1.5 F4/.5 E5 D5
      C5/1.5 E4/.5 D5 C5 B4/1.5 E4/.5 E5 -/1 E5/.5 E6 -/1 D#5/.5 E5/1.5 D#5/.5 E5 D#5 E5 D#5 E5 B4 D5 C5
      A4/1.5 C4/.5 E4 A4 B4/1.5 E4/.5 G#4 B4 C5/1.5 E4/.5 E5 D#5 E5 D#5 E5 B4 D5 C5 A4/1.5 C4/.5 E4 A4 B4/1.5
      E4/.5 C5 B4 A4/2`;
    const left = `
      -/4 A2/.5 E3 A3 -/1.5 E2/.5 E3 G#3 -/1.5 A2/.5 E3 A3 -/4.5 A2/.5 E3 A3 -/1.5 E2/.5 E3 G#3 -/1.5 A2/.5 E3
      A3/1 A2/.5 E3 A3 -/1.5 C3/.5 G3 C4 -/1.5 G2/.5 G3 B3 -/1.5 A2/.5 E3 A3 -/1.5 E2/.5 E3 E4 -/1 E4/.5 E5
      -/1 D#5/.5 E5 -/1 D#5/.5 E5 -/4.5 A2/.5 E3 A3 -/1.5 E2/.5 E3 G#3 -/1.5 A2/.5 E3 A3 -/4.5 A2/.5 E3 A3
      -/1.5 E2/.5 E3 G#3 -/1.5 A2/.5 E3 A3/1`;
    return piece(right, under(left, { vel: 0.44, pedal: 1.5, from: 1 }));
  }

  // 4. Nocturne Op. 9 No. 2 (Chopin): the theme and its ornamented repeat, one eighth = half a beat
  function songNocturne() {
    const right = `
      A#4/.5 G5/2 F5/.5 G5 F5/1.5 D#5/1 A#4/.5 G5/1 C5/.5 C6/1 G5/.5 A#5/1.5 G#5/1 G5/.5 F5/1.5 G5/1 D5/.5
      D#5/1.5 C5 A#4/.5 D6 C6 A#5/.25 G#5 G5 G#5 C5 D5 D#5/2.5 A#4/.5 G5/1.5 F5/.25 G5 F5 E5 F5 G5 F5/.5
      D#5/1.25 F5/.25 D#5 D5 D#5 F5 G5 B4 C5 C#5 C5 F5 E5 G#5 G5 C#6 C6 G5 A#5/1.5 G#5/1 G5/.5 F5/1.5 G5/.5 G5
      D5 D#5/1.5 C5 A#4/.5 D6 C6 A#5/.25 G#5 G5 G#5 C5 D5 D#5/2 D5/.5 G4+D#5/2`;
    const left = `
      -/.5 D#2 G3+D#4 A#3+D#4+G4 D#3 G#3+D4 B3+D4+G#4 D#2 G3+D#4 A#3+D#4+G4 D2 G3+D#4 A#3+D#4+G4 C2 G3+E4
      A#3+E4+G4 C3 G3+E4 C4+E4+A#4 F2 F3+C#4 A#3+C#4+E4 F2 F3+C4 G#3+C4+F4 A#2 F3+D4 A#3+D4+G#4 B2 G3+F4
      D4+F4+G4 C3 G3+D#4 C4+D#4+G4 A2 F#3+D#4 C4+D#4+F#4 A#2 F3+D#4 A#3+D#4+G#4 A#1 F3+D4 A#3+G#4 D#2 G3+D#4
      A#3+D#4+G4 D#3 G3+D#4 A#3+D#4+G4 D#3 G3+D#4 A#3+D#4+G4 D#3 G#3+D4 B3+D4+G#4 D#3 G3+D#4 A#3+D#4+G4 D3
      G3+D#4 A#3+D#4+G4 C3 G3+E4 A#3+E4+G4 C3 G3+E4 C4+E4+A#4 F2 F3+C#4 A#3+C#4+E4 F2 F3+C4 G#3+C4+F4 A#2
      F3+D4 A#3+D4+G#4 B2 G3+F4 D4+F4+G4 C3 G3+D#4 C4+D#4+G4 A2 F#3+D#4 C4+D#4+F#4 A#2 F3+D#4 A#3+D#4+G#4 A#1
      F3+D4 A#3+G#4 D#2 G3+D#4 A#3+D#4+G4 D#3 G3+D#4 D#2+A#2+D#3+G3/2`;
    return piece(right, under(left, { vel: 0.4, pedal: 1.5, from: 0.5 }));
  }

  // 5. Swan Lake, Act II scene (Tchaikovsky): the oboe theme in B minor, its climb and return; arpeggios for the harp
  function songSwanLake() {
    const right = `
      F#5/2 B4/.5 C#5 D5 E5 F#5/1.5 D5/.5 F#5/1.5 D5/.5 F#5/1.5 B4/.5 D5 B4 G4 D5 B4/2.5 E5/.5 D5 C#5 F#5/2
      B4/.5 C#5 D5 E5 F#5/1.5 D5/.5 F#5/1.5 D5/.5 F#5/1.5 B4/.5 D5 B4 G4 D5 B4/3 B4/1 C#5/1 D5 E5 F#5/.5 G5
      A5/1.5 G5/.5 F#5/1 G5/.5 A5 B5/1.5 A5/.5 G5/1 A5/.5 B5 C#6/1.5 B5/.5 F#5 D5 C#5 B4 C#5/1 D5 E5 F#5/.5 G5
      A5/1.5 G5/.5 F#5/1 G5/.5 A5 B5/1.5 A5/.5 G5/1 A5/.5 B5 C6/1.5 G5/.5 E5/1 G5/.5 C6 C#6/1.5 G#5/.5 C#6/1.5
      F#5/.5 F#5/2 B4/.5 C#5 D5 E5 F#5/1.5 D5/.5 F#5/1.5 D5/.5 F#5/1.5 B4/.5 D5 B4 G4 D5 F#4+B4!/4`;
    const [Bm, G, D, C] = ['B2/.5 F#3 B3 D4', 'G2/.5 D3 G3 B3', 'D3/.5 A3 D4 F#4', 'C3/.5 G3 C4 E4'];
    const [Fs, Fs7, Cs, Em] = ['F#2/.5 C#3 F#3 A#3', 'F#2/.5 C#3 E3 A#3', 'C#3/.5 G#3 C#4 F4', 'E3/.5 B3 E4 B3'];
    const theme = [Bm, Bm, Bm, Bm, Bm, G];
    const climb = [Fs7, Fs7, D, D, G, G];
    const left = [
      ...theme, Em, Fs, ...theme, Bm, Bm,
      ...climb, Fs, Bm, ...climb, C, C, Cs, Fs,
      ...theme, 'B1+F#2+B2+D3/4'
    ].join(' ');
    return piece(right, under(left, { vel: 0.42, pedal: 2 }));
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

  // 8. Rondo alla Turca, K. 331 (Mozart): the A minor march, its C major part and the A major chorus
  function songTurkishMarch() {
    const right = `
      B4/.25 A4 G#4 A4 C5/1 D5/.25 C5 B4 C5 E5/1 F5/.25 E5 D#5 E5 B5 A5 G#5 A5 B5 A5 G#5 A5 C6/1 A5/.5 C6 B5
      F#5+A5! E5+G5 F#5+A5 B5 F#5+A5! E5+G5 F#5+A5 B5 F#5+A5! E5+G5 D#5+F#5 E5/1 C5+E5!/.5 D5+F5 E5+G5 E5+G5
      A5/.25 G5 F5 E5 B4+D5/.5 G4 C5+E5! D5+F5 E5+G5 E5+G5 A5/.25 G5 F5 E5 B4+D5/1 A4+C5!/.5 B4+D5 C5+E5 C5+E5
      F5/.25 E5 D5 C5 G#4+B4/.5 E4 A4+C5! B4+D5 C5+E5 C5+E5 F5/.25 E5 D5 C5 G#4+B4/1 B4/.25 A4 G#4 A4 C5/1
      D5/.25 C5 B4 C5 E5/1 F5/.25 E5 D#5 E5 B5 A5 G#5 A5 B5 A5 G#5 A5 C6/1 A5/.5 B5 C6 B5 A5 G#5 A5 E5 F5 D5
      C5/1 B4 A4 A4+A5!/.5 B4+B5 C#5+C#6/1 A4+A5!/.5 B4+B5 C#5+C#6 B4+B5 A4+A5! G#4+G#5 F#4+F#5 G#4+G#5 A4+A5!
      B4+B5 G#4+G#5 E4+E5 A4+A5! B4+B5 C#5+C#6/1 A4+A5!/.5 B4+B5 C#5+C#6 B4+B5 A4+A5! G#4+G#5 F#4+F#5 B4+B5
      G#4+G#5! E4+E5 A4+A5/1`;
    const left = `
      -/1 A3/.5 C4+E4 C4+E4 C4+E4 A3 C4+E4 C4+E4 C4+E4 A3 C4+E4 A3 C4+E4 A3 C4+E4 C4+E4 C4+E4 E3 B3+E4 B3+E4
      B3+E4 E3 B3+E4 B3+E4 B3+E4 E3 B3+E4 B2 B3 E3/2 C3/.5 C4 E3 E4 G3/2 C3/.5 C4 E3 E4 G3/2 A2/.5 A3 C3 C4
      E3/2 A2/.5 A3 C3 C4 E3/2 A3/.5 C4+E4 C4+E4 C4+E4 A3 C4+E4 C4+E4 C4+E4 A3 C4+E4 A3 C4+E4 F3 A3+D#4 A3+D#4
      A3+D#4 E3 A3+E4 D3 F3+B3 C3 E3+A3 D3 F3+B3 E3+A3 E3+A3 E3+G#3 E3+G#3 A2+A3/2 A3/.5 A3 A3 A3 A3 A3 A3 A3
      D3 D3 D#3 D#3 E3 E3 E3 E3 A3 A3 A3 A3 A3 A3 A3 A3 D3 D3 E3 E3 A2/1`;
    return piece(right, under(left, { vel: 0.4, pedal: 1 }));
  }

  // 9. Hungarian Dance No. 5 (Brahms) in F sharp minor: both Allegro parts and the start of the Vivace
  function songHungarian5() {
    const right = `
      C#5/1.5 F#5/.5 A5/1.5 F#5/.5 F5/1.5 F#5/.25 G#5 F#5/2 D5/1.5 E5/.25 F#5 C#5/2 B4/.25 A4 A4 G#4 G#4/.75
      C#5/.25 F#4/2 C#5/1.5 F#5/.25 A5 C#6/1.5 A5/.5 G#5/1.5 A5/.25 B5 A5/2 D6/.25 E6 F#6 D6 C#6 D6 E6 C#6 B5
      C#6 D6 B5 A5 B5 C#6 A5 B5 A5 A5 G#5 G#5/.75 C#6/.25 F#5/2 C#6/1 C#6 D6/1.5 C#6/1 B5 A#5/.25 B5 C#6 B5
      A#5 C#6 B5/1 B5 B5 C#6/1.5 B5/1 A5 G#5/.25 A5 B5 A5 G#5 B5 A5/1 G#5 G#5 B5/.5 A5/1 G#5 F#5 F5/.25 F#5
      G#5 F#5 F5 G#5 F#5/1 C#6/.5 -/1.25 C#5/.25 D#5/1 F5 F#5/.5 F#5/1 F5/.25 F#5 G#5 F#5 F5 G#5 F#5/1 F#5/.5
      C#5 C#5 C#5 C#5 B4 A#4 B4 C#5 C#5 C#5 C#5 F#5 C#5 C#5 C#5 C#5 B4 A#4 G#4 F#4 F#4 F#4 F#4`;
    // The usual bass-and-chord accompaniment, built on the harmony of the score
    const [Fm, Cs, Bm, Bm6] = [
      'F#2/.5 F#3+A3+C#4 C#3 F#3+A3+C#4', 'C#3/.5 F3+G#3+B3 G#2 F3+G#3+B3',
      'B2/.5 F#3+B3+D4 F#2 F#3+B3+D4', 'B2/.5 F#3+G#3+D4 F#2 F#3+G#3+D4'
    ];
    const [Fs7, E7, A, D, Fs] = [
      'F#2/.5 F#3+A#3+E4 C#3 F#3+A#3+E4', 'E2/.5 E3+G#3+D4 B2 E3+G#3+D4', 'A2/.5 E3+A3+C#4 E2 E3+A3+C#4',
      'D3/.5 F#3+A3+D4 A2 F#3+A3+D4', 'F#2/.5 F#3+A#3+C#4 C#3 F#3+A#3+C#4'
    ];
    const end = 'F#2/.5 F#3+A3+C#4 F#2+C#3/1';
    const left = [
      Fm, Fm, Cs, Fm, Bm, Fm, Cs, end,
      Fm, Fm, Bm6, Fm, 'D3/.5 F#3+A3+D4 C#3 E3+G#3+C#4', 'B2/.5 F#3+B3+D4 A2 E3+A3+C#4', Cs, end,
      Fs7, Fs7, Bm, Bm, E7, E7, A, A,
      Cs, Cs, D, 'C#3/.5 F3+G#3+B3 F#2 F#3+A3+C#4', 'C#3/.5 F3+G#3+B3 -/1', 'C#3/.5 F3+B3 C#3 F3+B3', Fm, 'C#3/.5 F3+G#3+B3 F#2+C#3/1',
      Fs, Cs, Fs, Fs, Cs, 'F#2/.5 F#3+A#3+C#4 F#2+C#3/1'
    ].join(' ');
    return piece(right, under(left, { vel: 0.42, pedal: 1 }));
  }

  // 10. Moonlight Sonata, 3rd movement (Beethoven): bars 1 to 14, up to the first fermata
  function songMoonlight3() {
    const right = `
      -/.25 G#2 C#3 E3 G#3 C#3 E3 G#3 C#4 E3 G#3 C#4 E4 G#3 C#4 E4 G#4 C#4 E4 G#4 C#5 E4 G#4 C#5 E5 G#4 C#5 E5
      G#4+C#5+E5+G#5/.5 G#4+C#5+E5+G#5! -/.25 G#2 C3 D#3 G#3 C3 D#3 G#3 C4 D#3 G#3 C4 D#4 G#3 C4 D#4 G#4 C4
      D#4 G#4 C5 D#4 G#4 C5 D#5 G#4 C5 D#5 G#4+C5+D#5+G#5/.5 G#4+C5+D#5+G#5! -/.25 C#3 F3 G#3 C#4 F3 G#3 C#4
      F4 G#3 C#4 F4 G#4 C#4 F4 G#4 C#5 F4 G#4 C#5 F5 G#4 C#5 F5 G#5 C#5 F5 G#5 C#5+F5+G#5+C#6/.5
      C#5+F5+G#5+C#6! -/.25 C#3 F#3 A3 C#4 C#4 F#4 A4 C#5 C#5 F#5 A5 C#5+F#5+C#6/.5 C#5+F#5+C#6! -/.25 C#3 E3
      G3 C#4 C#4 E4 G4 C#5 C#5 E5 G5 C#5+G5+C#6/.5 C#5+G5+C#6! C5+G#5+C6! G#4/.25 G#5 G#4 G#5 A#4 G#5 C5 G#5
      C#5 G#5 D#5 G#5 C5 G#5 D#5 G#5 C#5 G#5 F#5 G#5 E5 G#5 D#5 G#5 C#5 G#5 C5 G#5 A4 G5 G#4 G#5 G#4 G#5 G#4
      G#5 A#4 G#5 C5 G#5 C#5 G#5 D#5 G#5 C5 G#5 D#5 G#5 C#5 G#5 F#5 G#5 E5 G#5 D#5 G#5 C#5 G#5 C5 G#5 A4 G5
      G#4 G#5 A4 G5 G#4 G#5 A4 G5 G#4 G#5 A4 G5 G#4 G#5 A4 G5 G#4+G#5/1 -/3`;
    const left = `
      C#2/.5 G#2 C#2 G#2 C#2 G#2 C#2 G#2 C#2 G#2 C#2 G#2 C#2 G#2 C#2+C#3 G#2 C2 G#2 C2 G#2 C2 G#2 C2 G#2 C2
      G#2 C2 G#2 C2 G#2 C2+C3 G#2 B1 G#2 B1 G#2 B1 G#2 B1 G#2 B1 G#2 B1 G#2 B1 G#2 B1+B2 G#2 A1 A2 A1 A2 A1 A2
      A1 A2 A1 A2 A1 A2 A1 A2 A1 A2 G#1+G#2 G#3+C4 C4 C#4 D#4 E4 F#4 D#4 F#4 E4 A4 G#4 F#4 E4 D#4 C#4 G#3+C4
      C4 C4 C#4 D#4 E4 F#4 D#4 F#4 E4 A4 G#4 F#4 E4 D#4 C#4 G#3+C4 G#3+C#4 G#3+C4 G#3+C#4 G#3+C4 G#3+C#4
      G#3+C4 G#3+C#4 G#3+C4/1 G#1+G#2/3`;
    return piece(right, under(left, { vel: 0.4, pedal: 1 }));
  }

  // 11. Flight of the Bumblebee (Rimsky-Korsakov): the solo line; its long trills are left out
  function songBumblebee() {
    const right = `
      E6/.25 D#6 D6 C#6 D6 C#6 C6 B5 C6 B5 A#5 A5 G#5 G5 F#5 F5 E5 D#5 D5 C#5 D5 C#5 C5 B4 C5 B4 A#4 A4 G#4 G4
      F#4 F4 E4 -/.75 E5/.25 D#5 D5 C#5 C5 F5 E5 D#5 E5 D#5 D5 C#5 C5 C#5 D5 D#5 E5 D#5 D5 C#5 C5 F5 E5 D#5 E5
      D#5 D5 C#5 C5 C#5 D5 D#5 E5 D#5 D5 C#5 D5 C#5 C5 B4 C5 C#5 D5 D#5 E5 F5 E5 D#5 E5 D#5 D5 C#5 D5 C#5 C5
      B4 C5 C#5 D5 D#5 E5 F#5 G5 G#5 A5 G#5 G5 F#5 F5 A#5 A5 G#5 A5 G#5 G5 F#5 F5 F#5 G5 G#5 A5 G#5 G5 F#5 F5
      A#5 A5 G#5 A5 G#5 G5 F#5 F5 F#5 G5 G#5 A5 G#5 G5 F#5 G5 F#5 F5 E5 F5 F#5 G5 G#5 A5 A#5 A5 G#5 A5 G#5 G5
      F#5 G5 F#5 F5 E5 F5 F#5 G5 G#5 A5 A#5 A5 G#5 A5/.5 - A4/.25 A#4 A4 G#4 A4 A#4 A4 G#4 A4 A#4 A4 G#4 A4
      A#4 A4 G#4 A4 A#4 B4 C5 C#5 C5 B4 A#4 A4 A#4 B4 C5 C#5 C5 B4 A#4 A4/.5 - D5/.25 D#5 D5 C#5 D5 D#5 D5 C#5
      D5 D#5 D5 C#5 D5 D#5 D5 C#5 D5 D#5 E5 F5 F#5 F5 E5 D#5 D5 D#5 E5 F5 F#5 F5 E5 D#5 D5 C#5 C5 B4 A#4 D#5
      D5 C#5 D5 C#5 C5 B4 A#4 B4 C5 C#5 D5 C#5 C5 B4 C5 B4 A#4 A4 A#4 B4 C5 C#5 C5 C#5 D5 D#5 E5 D#5 D5 C#5 D5
      C#5 C5 B4 C5 B4 A#4 A4 G#4 G4 F#4 F4 E4/2`;
    // Light bass-and-chord accompaniment on every beat, following the harmony
    const [Am, E7, A7, Dm, D7, Gm] = [
      'A2/.5 E3+A3+C4', 'E2/.5 E3+G#3+D4', 'A2/.5 E3+G3+C#4', 'D3/.5 F3+A3+D4', 'D3/.5 F#3+A3+C4', 'G2/.5 D3+G3+A#3'
    ];
    const left = [
      'E2+E3/1 -/7 E2+E3+G#3+B3/.5 -',
      Am, Am, Am, Am, Am, Am, Am, Am, Am, E7, Am, Am, Am, E7, Am, A7,
      Dm, Dm, Dm, Dm, Dm, Dm, Dm, Dm, Dm, A7, Dm, Dm, Dm, A7, Dm, Dm, Dm,
      A7, A7, A7, A7, A7, A7, A7, A7, A7,
      D7, D7, D7, D7, D7, D7, D7, D7, Gm, Gm, Gm, Gm, Gm, D7, Gm, Am, Am, E7, Am, E7,
      'E2+B2+E3+G#3/2'
    ].join(' ');
    return piece(right, under(left, { vel: 0.38, pedal: 1 }));
  }

  // 12. La Campanella (Liszt, S. 141 No. 3): the bell theme, one sixteenth = a quarter beat, small ornaments left out
  function songLaCampanella() {
    const right = `
      D#5/.25 D#6 D#6 D#7 D#6 D#7 C#6 D#7 B5 D#7 B5 D#7 A#5 D#7 G#5 D#7 G5 D#7 G#5 D#7 A#5 D#7 D#5 D#7 D#5 D#6
      E5 D#6 D#5 D#6 C#5 D#6 B4 D#6 B4 D#6 A#4 D#6 G#4 D#6 G4 D#6 G#4 D#6 A#4 D#6 D#4 D#5 D#5 D#6 D#6 D#7 D#6
      D#7 C#6 D#7 B5 D#7 B5 D#7 A#5 D#7 G#5 D#7 G5 D#7 G#5 D#7 A#5 D#7 D#5 D#7 D#5 D#6 E5 D#6 D#5 D#6 C#5+D#5
      D#6 D#5 D#6 G#5 B5 D#6 D#7 D#5 D#6 G5 A#5 D#6 D#7 G#3 D#4 B4 G#5 D#5 D#6 D#7 D#6 D#7 D#6 D#7 C#6 B5 D#7
      B5 D#7 A#5 D#7 G#5 D#7 G5 D#7 G#5 D#7 A#5 D#7 D#5 D#7 D#5 D#6 E5 D#6 D#5 D#6 C#5 D#6 B4 D#6 B4 D#6 A#4
      D#6 G#4 D#6 G4 D#6 G#4 D#6 A#4 D#6 D#4 D#5 D#5 D#6 D#6 D#7 D#6 D#7 C#6 D#7 B5 D#7 B5 D#7 A#5 D#7 G#5 D#7
      G5 D#7 G#5 D#7 A#5 D#7 D#5 D#7 D#5 D#6 E5 G#6 D#5 G#6 C#5 G#6 D#5 D#6 G#5 B5 D#6 D#7 D#5 D#6 G5 A#5 D#6
      D#7 G#2 B3 D#4 G#4 D#5 G#5 B5 D#6 G#6/.5`;
    const left = `
      -/2 G#3+D#4+B4/.5 -/1 B3+G#4+D#5/.5 -/1 D#4+A#4+G5/.5 -/1 G4+A#4/.5 -/1 G#4/.5 -/1 B3+D4+F4/.5 -/1
      D#4+G4/.5 -/2.5 G#3+D#4+B4/.5 -/1 B3+G#4+D#5/.5 -/1 D#4+A#4+G5/.5 -/1 G4+A#4/.5 -/1 G#4+B4/.5 -/1
      D#4+G4+C#5/.5 -/4 G#2/.5 D#3+B3/.25 -/.75 B2/.5 G#3+D#4/.25 -/.75 D#3/.5 A#3+G4/.25 -/.75 G4+A#4/.5
      G4+A#4/.25 -/.75 G#4/.5 G#4/.25 -/.75 B3+D4+F4/.5 B3+D4+F4/.25 -/.75 D#3+G4/.5 -/2.5 G#2/.5 D#3+B3/.25
      -/.75 B2/.5 G#3+D#4/.25 -/.75 D#3/.5 A#3+G4 - C#4+G#4+A#4 D#4+G#4+A#4 E4+G#4+A#4 D#4+G#4+B4 -/1
      D#3+C#4+G4/.5 -/3.5`;
    return piece(right, under(left, { vel: 0.42, pedal: 1.5, from: 0.5 }));
  }

  // 13. Journey Begins (Original Adventure Anime Opening in G Major): bright verse, rising
  // pre-chorus, soaring heroic chorus with driving piano accompaniment
  function songJourneyBegins() {
    const right = `
      D5/.5 G5 A5 B5 B5/1 A5/.5 G5
      A5/1 F#5/.5 G5 A5/1.5 D5/.5
      E5/.5 G5 A5 B5 D6/1 B5/.5 A5
      G5/1 E5/.5 G5 A5/1.5 B5/.5
      C6/1 B5/.5 A5 G5/1 E5/.5 G5
      F#5/1 G5/.5 A5 B5/1.5 A5/.5
      A5/.5 B5 C6/1 B5/.5 C6 D6/1
      E6/.5 D6 C6 E6 D6/1 A5+D6!/1
      B5+G6!/1 F#6/.5 E6 D6/1 B5/.5 D6
      A5+F#6!/1 E6/.5 D6 A5/1 B5/.5 D6
      G5+E6!/1 D6/.5 B5 G5 A5 B5 D6
      D6/1 B5/.5 D6 E6/1.5 D6/.5
      C6/.5 D6 E6/1 G6/.5 F#6 D6/1
      D6/.5 E6 F#6/1 G6/.5 F#6 E6/1
      C6/.5 D6 E6 G6 F#6/1 E6/.5 D6
      B5+G6!/1 D6/.5 B5 G5+B5+D6+G6!/2`;
    const left = `
      G2/.5 D3 G3+B3 D3 G2 D3 G3+B3 D3
      F#2 D3 A3+D4 D3 F#2 D3 A3+D4 D3
      E2 B2 E3+G3 B2 E2 B2 E3+G3 B2
      C3 G3 C4+E4 G3 D3 A3 D4+F#4 A3
      C3 G3 C4+E4 G3 C3 G3 C4+E4 G3
      B2 F#3 B3+D4 F#3 B2 F#3 B3+D4 F#3
      A2 E3 A3+C4 E3 B2 D3 G3+B3 D3
      C3 G3+C4+E4 C3 G3+C4+E4 D3 A3+D4+F#4 D2+D3+A3+D4/1
      G2/.5 D3 G3+B3 D3 G2 D3 G3+B3+D4 D3
      D2 A2 D3+F#3 A2 D2 A2 D3+F#3+A3 A2
      E2 B2 E3+G3 B2 E2 B2 E3+G3+B3 B2
      B2 F#3 B3+D4 F#3 C3 G3 C4+E4 G3
      C3 G3 C4+E4 G3 D3 A3 D4+F#4 A3
      B2 F#3 B3+D4 F#3 E2 B2 E3+G3+B3 B2
      A2 E3 A3+C4 E3 D2 A2 D3+F#3+C4 A2
      G2 D3 G3+B3 D3 G2+D3+G3+B3/2`;
    return piece(right, under(left, { vel: 0.42, pedal: 2 }));
  }

  // 14. Sunset Friends (Original Nostalgic Anime Ending in F Major): warm walking-home ballad
  // opening into a glowing Royal Road chorus over sweeping piano arpeggios
  function songSunsetFriends() {
    const right = `
      A4/1 C5/.5 D5 C5/1 A4/1
      G4/1 C5/.5 D5 E5/1.5 D5/.5
      C5/1 A4/.5 G4 A4/1 F4/1
      G4/1 A4/.5 C5 E5/1.5 D5/.5
      D5/1 F5/.5 G5 F5/1 D5/1
      C5/1 A4/.5 C5 F5/1.5 E5/.5
      D5/1 Bb4/.5 C5 D5/1 F5/1
      G5/1.5 F5/.5 E5/1 G5/1
      A5/1 G5/.5 F5 G5/1 A5/1
      G5/1.5 E5/.5 G5/1 C6/1
      A5/1.5 E5/.5 G5 A5 G5/1
      F5/1.5 D5/.5 E5 F5 A5/1
      Bb5/1 A5/.5 G5 F5/1 D5/1
      G5/1 F5/.5 G5 A5 G5 E5/1
      F5/1.5 C5/.5 D5/1 F5/1
      A5/1 G5/.5 F5 C5+F5+A5!/2`;
    // Whole-bar chords hold the pedal for four beats; split bars clear it every two
    const left4 = `
      F2/.5 C3 F3 A3 C4 A3 F3 C3
      E2 C3 G3 C4 G3 C4 G3 C3
      D2 A2 D3 F3 A3 F3 D3 A2
      A2 E3 A3 C4 E3 A3 C4 E3
      Bb2 F3 A3 D4 A3 F3 A3 F3
      A2 F3 A3 C4 F3 A3 C4 F3
      G2 D3 G3 Bb3 D4 Bb3 G3 D3
      -/4
      Bb1/.5 F2 Bb2 D3 F3 A3 D4 F3
      C2 G2 C3 E3 G3 C4 E4 G3
      A1 E2 A2 C3 E3 A3 C4 E3
      -/4
      Bb1/.5 F2 Bb2 D3 F3 A3 D4 F3`;
    const left2 = `
      -/28
      C2/.5 G2 C3 F3 C2 G2 Bb2 E3
      -/12
      D2/.5 A2 D3 F3 C2 A2 D3 F3
      -/4
      G2/.5 D3 G3 Bb3 C2 G2 Bb2 E3
      F2 C3 F3 A3 F2 D3 F3 Bb3
      F2 C3 F3 A3 F2+C3+F3+A3/2`;
    return piece(
      right,
      under(left4, { vel: 0.42, pedal: 4 }),
      under(left2, { vel: 0.42, pedal: 2 })
    );
  }

  // =========================================================================
  // SONG CATALOG METADATA
  // =========================================================================
  // `bpm` is the tempo the piece is really played at, counted in the beats its notes are written in
  // (an eighth note for Canon and Für Elise). Fast songs are not slowed down to make them playable:
  // tapStepOf() decides how many of their notes share one tap.
  window.MT.SONGS = [
    {
      id: 'canon',
      previewBeat: 144,
      preserveScore: true,
      title: 'Canon in D · 57 bars',
      titleKo: '캐논 · 악보 57마디',
      artist: 'Johann Pachelbel',
      genre: 'classic',
      difficulty: 'normal',
      bpm: 108,
      level: 1.5,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'aurora',
      featured: true,
      compose: songCanon
    },
    {
      id: 'friends_ending',
      preserveScore: true,
      previewBeat: 16,
      title: 'We Are All Friends · Extended',
      titleKo: '우리는 모두 친구 · 확장판',
      artist: '포켓몬스터 엔딩',
      genre: 'edm',
      difficulty: 'easy',
      bpm: 112,
      level: 1.45,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'sunset',
      compose: songFriendsEnding
    },
    {
      id: 'canon_piano',
      preserveScore: true,
      previewBeat: 64,
      title: 'Canon in D · Piano',
      titleKo: '캐논 · 피아노 소품',
      artist: 'Johann Pachelbel',
      genre: 'classic',
      difficulty: 'normal',
      bpm: 88,
      level: 1.5,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'sakura',
      compose: songCanonPiano
    },
    {
      id: 'sunset_friends',
      previewBeat: 32,
      title: 'Sunset Friends',
      titleKo: '노을빛 친구들 (엔딩풍)',
      artist: 'Magic Studio',
      genre: 'edm',
      difficulty: 'easy',
      bpm: 94,
      level: 1.55,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'sunset',
      compose: songSunsetFriends
    },
    {
      id: 'journey_begins',
      previewBeat: 32,
      title: 'Journey Begins',
      titleKo: '모험의 시작 (오프닝풍)',
      artist: 'Magic Studio',
      genre: 'edm',
      difficulty: 'normal',
      bpm: 126,
      level: 1.45,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'aurora',
      compose: songJourneyBegins
    },
    {
      id: 'fur_elise',
      title: 'Für Elise',
      titleKo: '엘리제를 위하여',
      artist: 'Ludwig van Beethoven',
      genre: 'classic',
      difficulty: 'normal',
      bpm: 120,
      level: 1.2,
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
      bpm: 90,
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
      bpm: 100,
      level: 1.6,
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
      bpm: 124,
      voice: 'edm',
      accompStyle: 'edm',
      theme: 'neon',
      compose: songNeonRush
    },
    {
      id: 'turkish_march',
      previewBeat: 48,
      title: 'Turkish March',
      titleKo: '터키 행진곡 (Rondo Alla Turca)',
      artist: 'W. A. Mozart',
      genre: 'classic',
      difficulty: 'hard',
      bpm: 120,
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
      bpm: 76,
      level: 1.3,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'emerald',
      compose: songSwanLake
    },
    {
      id: 'nocturne',
      foldQuick: true, // the ornaments sound on their own below Master, although they are slow enough to tap
      title: 'Nocturne Op. 9 No. 2',
      titleKo: '쇼팽 녹턴 Op. 9 No. 2',
      artist: 'Frédéric Chopin',
      genre: 'classic',
      difficulty: 'easy',
      bpm: 66,
      level: 1.45,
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
      bpm: 116,
      level: 1.15,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'sunset',
      compose: songHungarian5
    },
    {
      id: 'moonlight_3',
      title: 'Moonlight Sonata 3rd Mov.',
      titleKo: '월광 소나타 3악장',
      artist: 'Ludwig van Beethoven',
      genre: 'extreme',
      difficulty: 'extreme',
      bpm: 140,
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
      bpm: 150,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'emerald',
      compose: songBumblebee
    },
    {
      id: 'la_campanella',
      title: 'La Campanella',
      titleKo: '라 캄파넬라 (리스트)',
      artist: 'Franz Liszt',
      genre: 'extreme',
      difficulty: 'extreme',
      bpm: 84,
      voice: 'grand',
      accompStyle: 'piano',
      theme: 'sakura',
      compose: songLaCampanella
    }
  ];

  // =========================================================================
  // PLAYABLE DIFFICULTY PRESETS (User-selectable across all 16 songs!)
  // =========================================================================
  window.MT.DIFFICULTY_MODES = {
    easy: {
      id: 'easy',
      speedMult: 0.78,
      maxTapRate: 3.3, // most taps per second in the first lap; quicker notes share a tap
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
      maxTapRate: 5.9,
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
      maxTapRate: 7,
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
      maxTapRate: 11,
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

  /** Beats between taps in the quickest passages: the finest step this difficulty can still tap. */
  function tapStepOf(song, mode) {
    const bps = (song.bpm / 60) * mode.speedMult;
    const finest = song.foldQuick && mode.id !== 'master' ? 0.5 : 0.25;
    return [0.25, 0.5, 1].find((step) => step >= finest && (step === 1 || bps / step <= mode.maxTapRate));
  }

  /** Notes quicker than `step`, and quick notes leading into the next beat, are played by the tile before them. */
  function foldQuickNotes(events, step) {
    const out = [];
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      const prev = out[out.length - 1];
      const since = prev ? e.beat - prev.beat : 9;
      const toNext = i + 1 < events.length ? events[i + 1].beat - e.beat : 9;
      const offStep = Math.abs(e.beat / step - Math.round(e.beat / step)) > 0.01;
      const leadsIn = step < 1 && offStep && toNext < 0.49 && prev && !prev.isHold && since < 1.3;
      if (prev && !e.isHold && (since < (offStep ? step - 0.01 : 0.49) || leadsIn)) {
        prev.follow.push({ dt: since, notes: e.notes, duration: e.duration });
      } else {
        out.push(Object.assign({ follow: [] }, e));
      }
    }
    return out;
  }

  window.MT.buildSongChart = function (song, loopIndex = 0, beatOffset = 0, diffId = 'normal') {
    const raw = song.compose();
    const mode = window.MT.getDifficultyMode(diffId);
    const tapStep = tapStepOf(song, mode);
    const events = tapStep > 0.25 ? foldQuickNotes(raw.events, tapStep) : raw.events;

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
      const extra = roomy && !song.preserveScore && (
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
    const followsTaps = !accomp.some((ev) => ev.drum);
    if (followsTaps) {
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
      followsTaps,
      totalBeats: raw.totalBeats,
      rowBeats: rowBeatsOf(events)
    };
  };
})();
