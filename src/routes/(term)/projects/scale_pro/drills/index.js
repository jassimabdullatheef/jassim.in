/**
 * Piano Drills Library
 * 
 * Scale-degree based notation system that can be transposed to any key + scale/mode.
 * 
 * FORMAT:
 * - Pattern values are SCALE DEGREES (0-indexed): 0=root, 1=2nd, 2=3rd, 3=4th, 4=5th, 5=6th, 6=7th
 * - Degrees >= 7 span into the next octave (7=root+octave, 8=2nd+octave, etc.)
 * - Chord: array of degrees [0, 2, 4] = root-3rd-5th triad
 * - Duration: note value (1=whole, 2=half, 4=quarter, 8=eighth, 16=sixteenth)
 * 
 * TYPES:
 * - "explicit": notes array contains the full exercise
 * - "scale-sequence": pattern repeats, shifting by 'step' scale degrees each time
 * - "hanon-style": ascending pattern (8 reps, +1 each), then descending inverted pattern (8 reps, -1 each)
 */

import basicExercises from './basic-exercises.json';
import chordProgressions from './chord-progressions.json';
import arpeggios from './arpeggios.json';
import songs from './songs.js';

// Note names for display
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

// Keys that conventionally use flats
const FLAT_KEYS = ['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb'];

/**
 * Convert interval notation (W, H, W+H) to semitones
 */
function intervalToSemitones(interval) {
  switch (interval) {
    case 'H': return 1;
    case 'W': return 2;
    case 'W+H': return 3;
    default: return parseInt(interval) || 0;
  }
}

/**
 * Get the semitone index of a note name (0-11)
 * @param {string} noteName - e.g., "C", "F#", "Bb"
 * @returns {number}
 */
export function getNoteIndex(noteName) {
  const normalized = noteName.charAt(0).toUpperCase() + noteName.slice(1).toLowerCase();
  let index = NOTE_NAMES.indexOf(normalized);
  if (index === -1) {
    index = NOTE_NAMES_FLAT.indexOf(normalized);
  }
  return index;
}

/**
 * Build the actual scale notes (as semitone offsets from root) from interval pattern
 * @param {string[]} intervals - e.g., ["W", "W", "H", "W", "W", "W", "H"]
 * @returns {number[]} - semitone offsets for each scale degree [0, 2, 4, 5, 7, 9, 11]
 */
export function buildScaleOffsets(intervals) {
  const offsets = [0];
  let current = 0;
  
  for (let i = 0; i < intervals.length - 1; i++) {
    current += intervalToSemitones(intervals[i]);
    offsets.push(current);
  }
  
  return offsets;
}

/**
 * Convert a scale degree to semitone offset, handling octave overflow
 * @param {number} degree - 0-indexed scale degree (can be >= 7 for higher octaves, or negative)
 * @param {number[]} scaleOffsets - semitone offsets for scale degrees [0, 2, 4, 5, 7, 9, 11]
 * @returns {number} - semitone offset from root
 */
export function degreeToSemitones(degree, scaleOffsets) {
  const scaleLength = scaleOffsets.length;
  
  if (degree >= 0) {
    const octaveOffset = Math.floor(degree / scaleLength) * 12;
    const degreeInOctave = degree % scaleLength;
    return scaleOffsets[degreeInOctave] + octaveOffset;
  } else {
    // Handle negative degrees (going below root)
    const octaveOffset = Math.floor(degree / scaleLength) * 12;
    const degreeInOctave = ((degree % scaleLength) + scaleLength) % scaleLength;
    return scaleOffsets[degreeInOctave] + octaveOffset;
  }
}

/**
 * Get note name from semitone offset
 * @param {number} semitones - semitone offset from root
 * @param {string} rootKey - root key name
 * @param {number} baseOctave
 * @param {boolean} useFlats 
 * @returns {{ name: string, octave: number, midi: number }}
 */
export function semitonesToNote(semitones, rootKey, baseOctave = 4, useFlats = false) {
  const rootIndex = getNoteIndex(rootKey);
  const absoluteSemitone = rootIndex + semitones;
  const noteIndex = ((absoluteSemitone % 12) + 12) % 12;
  const octaveShift = Math.floor(absoluteSemitone / 12);
  
  const noteNames = useFlats ? NOTE_NAMES_FLAT : NOTE_NAMES;
  
  return {
    name: noteNames[noteIndex],
    octave: baseOctave + octaveShift,
    midi: (baseOctave + 1) * 12 + rootIndex + semitones
  };
}

/**
 * Transpose a scale degree to actual note
 * @param {number|number[]} degreeOrChord - scale degree or array of degrees
 * @param {string} rootKey - e.g., "C", "F#"
 * @param {number[]} scaleOffsets - from buildScaleOffsets()
 * @param {number} baseOctave 
 * @param {boolean} useFlats 
 */
export function transposeDegree(degreeOrChord, rootKey, scaleOffsets, baseOctave = 4, useFlats = false) {
  if (Array.isArray(degreeOrChord)) {
    return degreeOrChord.map(d => transposeDegree(d, rootKey, scaleOffsets, baseOctave, useFlats));
  }
  
  const semitones = degreeToSemitones(degreeOrChord, scaleOffsets);
  return semitonesToNote(semitones, rootKey, baseOctave, useFlats);
}

/**
 * Expand a hanon-style drill into full scale degrees
 * 
 * Standard: ascending (8 reps shifting up), then descending (8 reps shifting down)
 * Reverse: descending first (8 reps shifting down), then ascending (8 reps shifting up)
 * 
 * @param {object} drill 
 * @param {number} [barsToShow] - Optional limit on number of bars to generate
 * @returns {number[]}
 */
export function expandHanonStyle(drill, barsToShow) {
  const { pattern, repeats = 8, reverse = false } = drill;
  const degrees = [];
  
  const maxPatternDegree = Math.max(...pattern);
  const minPatternDegree = Math.min(...pattern);
  
  // If barsToShow is specified, limit the output
  const totalBars = barsToShow ?? (repeats * 2); // Full exercise is 2x repeats (ascending + descending)
  const ascendingBars = Math.min(repeats, totalBars);
  const descendingBars = Math.max(0, totalBars - repeats);
  
  if (reverse) {
    // REVERSE: Descending first, then ascending
    // Start high, go down by -1 each rep, then back up
    
    const startDegree = (repeats - 1); // Start offset for descending
    
    // DESCENDING: pattern shifts down by 1 each repetition
    for (let rep = 0; rep < ascendingBars; rep++) {
      pattern.forEach(degree => {
        degrees.push(degree + startDegree - rep);
      });
    }
    
    // ASCENDING: inverted pattern, shifts up by 1 each repetition
    const invertedPattern = pattern.map(d => -d);
    const lowestPoint = minPatternDegree; // Where descending ends
    
    for (let rep = 0; rep < descendingBars; rep++) {
      invertedPattern.forEach(offset => {
        degrees.push(lowestPoint + rep + offset);
      });
    }
  } else {
    // STANDARD: Ascending first, then descending
    
    // Calculate the peak degree (where ascending ends)
    const peakStartDegree = (repeats - 1) + maxPatternDegree;
    
    // ASCENDING: pattern shifts up by 1 each repetition
    for (let rep = 0; rep < ascendingBars; rep++) {
      pattern.forEach(degree => {
        degrees.push(degree + rep);
      });
    }
    
    // DESCENDING: inverted pattern, shifts down by 1 each repetition
    const invertedPattern = pattern.map(d => -d);
    
    for (let rep = 0; rep < descendingBars; rep++) {
      const startDegree = peakStartDegree - rep;
      invertedPattern.forEach(offset => {
        degrees.push(startDegree + offset);
      });
    }
  }
  
  return degrees;
}

/**
 * Expand a scale-sequence type drill into full scale degrees
 * @param {object} drill 
 * @returns {number[]}
 */
export function expandScaleSequence(drill) {
  const { pattern, step = 1, repeats } = drill;
  const degrees = [];
  
  // Ascending
  for (let i = 0; i < repeats; i++) {
    const offset = i * step;
    pattern.forEach(degree => {
      degrees.push(degree + offset);
    });
  }
  
  // Descending (reverse pattern, go back down)
  for (let i = repeats - 1; i >= 0; i--) {
    const offset = i * step;
    const reversedPattern = [...pattern].reverse();
    reversedPattern.forEach(degree => {
      degrees.push(degree + offset);
    });
  }
  
  return degrees;
}

/**
 * Expand a chord progression into individual chord events
 * @param {object} drill - chord progression drill
 * @param {number} [barsToShow] - Optional limit on number of bars
 * @returns {Array<{ bass: number[], voicing: number[] }>}
 */
export function expandChordProgression(drill, barsToShow) {
  const { chords, repeats = 1 } = drill;
  const result = [];
  
  const totalChords = barsToShow ?? (chords.length * repeats);
  let chordsAdded = 0;
  
  for (let rep = 0; rep < repeats && chordsAdded < totalChords; rep++) {
    for (let i = 0; i < chords.length && chordsAdded < totalChords; i++) {
      result.push({
        bass: chords[i].bass,
        voicing: chords[i].voicing
      });
      chordsAdded++;
    }
  }
  
  return result;
}

/**
 * Transpose a chromatic semitone offset to actual note
 * Used for chord progressions which are stored as chromatic offsets (0-11)
 * @param {number} semitoneOffset - chromatic semitone offset from root (0-11, can exceed for higher octaves)
 * @param {string} rootKey - target key (e.g., "C", "F#")
 * @param {number} baseOctave - base octave
 * @param {boolean} useFlats - whether to use flat notation
 * @returns {{ name: string, octave: number, midi: number }}
 */
export function transposeChromaticSemitone(semitoneOffset, rootKey, baseOctave = 4, useFlats = false) {
  const rootIndex = getNoteIndex(rootKey);
  const absoluteSemitone = rootIndex + semitoneOffset;
  const noteIndex = ((absoluteSemitone % 12) + 12) % 12;
  const octaveShift = Math.floor(absoluteSemitone / 12);
  
  const noteNames = useFlats ? NOTE_NAMES_FLAT : NOTE_NAMES;
  
  return {
    name: noteNames[noteIndex],
    octave: baseOctave + octaveShift,
    midi: (baseOctave + 1) * 12 + rootIndex + semitoneOffset
  };
}

/**
 * Get chord progression notes for both hands
 * Chord progressions use chromatic semitone offsets (not scale degrees)
 * so they transpose correctly to all 12 keys
 * @param {object} drill - chord progression drill
 * @param {string} key - target key
 * @param {string[]} scaleIntervals - scale intervals (not used for chord progressions)
 * @param {object} options - { octave, barsToShow }
 * @returns {{ rightHand: Array, leftHand: Array }}
 */
export function getChordProgressionNotes(drill, key, scaleIntervals, options = {}) {
  const { octave = 4, barsToShow } = options;
  const useFlats = FLAT_KEYS.includes(key);
  const duration = drill.duration || 4;
  
  const chordEvents = expandChordProgression(drill, barsToShow);
  
  const rightHand = [];
  const leftHand = [];
  
  for (const event of chordEvents) {
    // Right hand: chord voicing (octave 4)
    // Voicings are chromatic semitone offsets from root
    const rhNotes = event.voicing.map(semitone => 
      transposeChromaticSemitone(semitone, key, octave, useFlats)
    );
    rightHand.push({ notes: rhNotes, duration });
    
    // Left hand: bass notes (octave 2-3)
    const lhNotes = event.bass.map(semitone => 
      transposeChromaticSemitone(semitone, key, octave - 2, useFlats)
    );
    leftHand.push({ notes: lhNotes, duration });
  }
  
  return { rightHand, leftHand };
}

/**
 * Get the notes for a drill, transposed to a specific key and scale
 * @param {object} drill - drill object
 * @param {string} key - target key (e.g., "C", "F#")
 * @param {string[]} scaleIntervals - e.g., ["W", "W", "H", "W", "W", "W", "H"]
 * @param {object} options - { octave, hand, barsToShow }
 * @returns {Array<{ name: string, octave: number, midi: number, duration: number }>}
 */
export function getDrillNotes(drill, key, scaleIntervals, options = {}) {
  const { octave = 4, hand = 'right', barsToShow } = options;
  const scaleOffsets = buildScaleOffsets(scaleIntervals);
  const useFlats = FLAT_KEYS.includes(key);
  
  // Handle chord progressions separately
  if (drill.type === 'chord-progression') {
    const { rightHand, leftHand } = getChordProgressionNotes(drill, key, scaleIntervals, { octave, barsToShow });
    return hand === 'left' ? leftHand : rightHand;
  }
  
  let degrees;
  if (drill.type === 'hanon-style') {
    // Pass barsToShow to get proper ascending + descending pattern
    degrees = expandHanonStyle(drill, barsToShow);
  } else if (drill.type === 'scale-sequence') {
    degrees = expandScaleSequence(drill);
    if (barsToShow) {
      const patternLength = drill.pattern.length;
      degrees = degrees.slice(0, patternLength * barsToShow);
    }
  } else {
    degrees = drill.notes || drill.pattern;
    if (barsToShow) {
      const patternLength = (drill.pattern || drill.notes).length;
      degrees = degrees.slice(0, patternLength * barsToShow);
    }
  }
  
  const duration = drill.duration || 8;
  
  // Left hand plays one octave lower
  const baseOctave = hand === 'left' ? octave - 1 : octave;
  
  return degrees.map(degree => {
    const note = transposeDegree(degree, key, scaleOffsets, baseOctave, useFlats);
    
    if (Array.isArray(note)) {
      return { notes: note, duration };
    }
    
    return { ...note, duration };
  });
}

/**
 * Get both hands' notes for a drill
 * @param {object} drill 
 * @param {string} key 
 * @param {string[]} scaleIntervals 
 * @param {object} options - { octave, barsToShow }
 * @returns {{ rightHand: Array, leftHand: Array }}
 */
export function getDrillNotesForBothHands(drill, key, scaleIntervals, options = {}) {
  const { octave = 4, barsToShow } = options;
  
  // Chord progressions have different voicings for each hand
  if (drill.type === 'chord-progression') {
    return getChordProgressionNotes(drill, key, scaleIntervals, { octave, barsToShow });
  }
  
  return {
    rightHand: getDrillNotes(drill, key, scaleIntervals, { octave, hand: 'right', barsToShow }),
    leftHand: getDrillNotes(drill, key, scaleIntervals, { octave, hand: 'left', barsToShow })
  };
}

/**
 * Get just the base pattern transposed (without expanding sequences)
 * @param {object} drill 
 * @param {string} key 
 * @param {string[]} scaleIntervals
 * @param {number} octave 
 */
export function getDrillPattern(drill, key, scaleIntervals, octave = 4) {
  const scaleOffsets = buildScaleOffsets(scaleIntervals);
  const useFlats = FLAT_KEYS.includes(key);
  
  // Chord progressions use chromatic transposition
  if (drill.type === 'chord-progression') {
    return drill.chords.map(chord => {
      // Use chromatic transposition for chord progressions
      const notes = chord.voicing.map(semitone => 
        transposeChromaticSemitone(semitone, key, octave, useFlats)
      );
      // Build chord name from root note + quality
      const rootNote = transposeChromaticSemitone(chord.bass[0], key, octave, useFlats);
      const chordName = rootNote.name + (chord.quality === 'minor' ? 'm' : '');
      return { notes, chordName, numeral: chord.numeral };
    });
  }
  
  const pattern = drill.pattern || drill.notes;
  return pattern.map(degree => transposeDegree(degree, key, scaleOffsets, octave, useFlats));
}

/**
 * Get the full exercise broken into bars/measures
 * @param {object} drill 
 * @param {string} key 
 * @param {string[]} scaleIntervals 
 * @param {number} octave 
 * @returns {Array<Array>} - array of bars, each bar is array of notes
 */
export function getDrillBars(drill, key, scaleIntervals, octave = 4) {
  const notes = getDrillNotes(drill, key, scaleIntervals, { octave });
  const patternLength = drill.pattern.length;
  
  const bars = [];
  for (let i = 0; i < notes.length; i += patternLength) {
    bars.push(notes.slice(i, i + patternLength));
  }
  
  return bars;
}

/**
 * Format notes as a readable string
 * @param {Array} notes 
 * @returns {string}
 */
export function formatNotesAsString(notes) {
  return notes.map(n => {
    if (n.notes) {
      return `[${n.notes.map(note => `${note.name}${note.octave}`).join(' ')}]`;
    }
    return `${n.name}${n.octave}`;
  }).join(' ');
}

/**
 * Format just note names (without octave)
 * @param {Array} notes 
 * @returns {string}
 */
export function formatNoteNames(notes) {
  return notes.map(n => {
    if (n.notes) {
      return `[${n.notes.map(note => note.name).join(' ')}]`;
    }
    return n.name;
  }).join(' ');
}

// Export all drills
export const drills = {
  basicExercises,
  chordProgressions,
  arpeggios
};

// ── ABC spelling ───────────────────────────────────────────────────────

const ABC_LETTERS = ['C', 'C', 'D', 'D', 'E', 'F', 'F', 'G', 'G', 'A', 'A', 'B'];
const ABC_FLAT_LETTERS = ['C', 'D', 'D', 'E', 'E', 'F', 'G', 'G', 'A', 'A', 'B', 'B'];
const BLACK_KEY = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];

/**
 * Spells MIDI notes as ABC for a score written without a key signature:
 * every accidental is written out, once per bar, and cancelled when the
 * natural comes back. That is correct in any key, scale or mode. In ABC,
 * `C` is middle C (C4), `c` is C5 and `C,` is C3.
 */
function abcSpeller() {
  // Accidentals in force in the current bar, per letter and octave.
  let inForce = new Map();
  return {
    /** @param {number} midi @param {boolean} [flat] spell black keys as flats */
    pitch(midi, flat = false) {
      const pc = ((midi % 12) + 12) % 12;
      const octave = Math.floor(midi / 12) - 1;
      const letter = flat ? ABC_FLAT_LETTERS[pc] : ABC_LETTERS[pc];
      const slot = letter + octave;
      // 1 = sharp, -1 = flat, 0 = natural
      const want = BLACK_KEY[pc] ? (flat ? -1 : 1) : 0;
      const have = inForce.get(slot) ?? 0;
      let acc = '';
      if (want !== have) {
        acc = want === 1 ? '^' : want === -1 ? '_' : '=';
        inForce.set(slot, want);
      }
      const name = octave >= 5
        ? letter.toLowerCase() + "'".repeat(octave - 5)
        : letter + ','.repeat(4 - octave);
      return acc + name;
    },
    /** A bar line ends every accidental. */
    barline() {
      inForce = new Map();
    },
  };
}

/**
 * Time signature for bars of `count` notes of value `duration`, or "none"
 * when they do not fill a familiar bar.
 */
function meterFor(count, duration) {
  const eighths = (count * 8) / duration;
  return { 4: '2/4', 6: '6/8', 8: '4/4', 12: '12/8' }[eighths] ?? 'none';
}

// ── Songs ──────────────────────────────────────────────────────────────

const LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "F#4" → MIDI number */
function nameToMidi(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) return 60;
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return (Number(m[3]) + 1) * 12 + LETTER_PC[m[1]] + acc;
}

/**
 * Semitones to move a song so its tonic lands on the selected key, taking
 * the shorter way round so the register stays close to the original.
 */
export function songShift(song, key) {
  let shift = (getNoteIndex(key) - getNoteIndex(song.tonic) + 12) % 12;
  if (shift > 6) shift -= 12;
  return shift;
}

/**
 * Parse one hand of a song into timed events, transposed to `key`.
 * `start` and `units` are in sixteenth notes.
 * @returns {Array<{ start: number, units: number, rest: boolean, notes: Array<{ name: string, octave: number, midi: number }> }>}
 */
function parseSongHand(source, shift) {
  let start = 0;
  return source
    .split(/\s+/)
    .filter((t) => t && t !== '|')
    .map((token) => {
      const [what, len] = token.split(':');
      const units = Number(len) || 1;
      const notes = what === 'r' ? [] : what.split('+').map((n) => {
        const midi = nameToMidi(n) + shift;
        // A flat keeps its spelling while the song is in its own key; once
        // transposed, black keys are all written as sharps.
        const flat = shift === 0 && n.includes('b');
        return {
          name: NOTE_NAMES[midi % 12],
          label: flat ? NOTE_NAMES_FLAT[midi % 12] : NOTE_NAMES[midi % 12],
          flat,
          octave: Math.floor(midi / 12) - 1,
          midi,
        };
      });
      const event = { start, units, rest: notes.length === 0, notes };
      start += units;
      return event;
    });
}

/** Both hands of a song as timed events, transposed to `key`. */
export function getSongHands(song, key) {
  const shift = songShift(song, key);
  return {
    rightHand: parseSongHand(song.rh, shift),
    leftHand: parseSongHand(song.lh, shift),
  };
}

/** Rhythms an eighth-note exercise can be practised in. */
export const RHYTHMS = [
  { id: 'straight', name: 'straight' },
  { id: 'long-short', name: 'long–short' },
  { id: 'short-long', name: 'short–long' },
];

/** True when a drill can be played in the dotted rhythms above. */
export function supportsRhythm(drill) {
  // Pairs of eighths, so the pattern must have an even number of them.
  return !!drill && drill.type === 'hanon-style'
    && (drill.duration || 8) === 8 && drill.pattern.length % 2 === 0;
}

/**
 * Where note `i` of an eighth-note exercise starts and how long it lasts,
 * in beats, for a rhythm. Pairs of eighths become dotted pairs.
 */
function rhythmSlot(i, rhythm) {
  const pair = Math.floor(i / 2);
  const second = i % 2 === 1;
  if (rhythm === 'long-short') return second ? { t: pair + 0.75, len: 0.25 } : { t: pair, len: 0.75 };
  if (rhythm === 'short-long') return second ? { t: pair + 0.25, len: 0.75 } : { t: pair, len: 0.25 };
  return { t: i / 2, len: 0.5 };
}

/**
 * Both hands of any drill or song as timed events. `t` and `len` are in
 * metronome beats; each hand's list matches, one for one, the notes and
 * rests drawn in that hand's staff.
 * @returns {{
 *   rightHand: Array<{ t: number, len: number, rest: boolean, notes: Array<{ name: string, octave: number, midi: number }> }>,
 *   leftHand: Array<{ t: number, len: number, rest: boolean, notes: Array<{ name: string, octave: number, midi: number }> }>,
 *   totalBeats: number, barBeats: number, pickupBeats: number,
 * }}
 */
export function getHandEvents(drill, key, scaleIntervals, options = {}) {
  if (drill.type === 'song') {
    const { rightHand, leftHand } = getSongHands(drill, key);
    const beat = drill.beat || 4;
    const [num, den] = drill.meter.split('/').map(Number);
    const timed = (events) => events.map((e) => ({
      t: e.start / beat, len: e.units / beat, rest: e.rest, notes: e.notes,
    }));
    const last = rightHand[rightHand.length - 1];
    return {
      rightHand: timed(rightHand),
      leftHand: timed(leftHand),
      totalBeats: last ? (last.start + last.units) / beat : 0,
      barBeats: (num * 16) / den / beat,
      pickupBeats: (drill.pickup || 0) / beat,
    };
  }
  const { rightHand, leftHand } = getDrillNotesForBothHands(drill, key, scaleIntervals, options);
  const isChords = drill.type === 'chord-progression';
  const duration = drill.duration || (isChords ? 4 : 8);
  const perBeat = duration / 4;
  const rhythm = supportsRhythm(drill) ? options.rhythm || 'straight' : 'straight';
  const timed = (notes) => notes.map((n, i) => ({
    ...(rhythm === 'straight' ? { t: i / perBeat, len: 1 / perBeat } : rhythmSlot(i, rhythm)),
    rest: false,
    notes: n.notes ?? [n],
  }));
  const totalBeats = rightHand.length / perBeat;
  const patternLength = drill.pattern?.length || rightHand.length;
  // Chords are barred in 4/4; a pattern that is played once is a single bar.
  const barBeats = isChords
    ? 4
    : rightHand.length <= patternLength
      ? totalBeats
      : patternLength / perBeat;
  return {
    rightHand: timed(rightHand),
    leftHand: timed(leftHand),
    totalBeats,
    barBeats: barBeats || totalBeats || 1,
    pickupBeats: 0,
  };
}

/** The bars of a piece as beat ranges; an upbeat belongs to the first bar. */
export function getBars({ totalBeats, barBeats, pickupBeats }) {
  const bars = [];
  const count = Math.max(1, Math.ceil((totalBeats - pickupBeats) / barBeats - 1e-9));
  for (let n = 0; n < count; n++) {
    bars.push({
      start: n === 0 ? 0 : pickupBeats + n * barBeats,
      end: Math.min(totalBeats, pickupBeats + (n + 1) * barBeats),
    });
  }
  return bars;
}

/**
 * When each note of a drill falls, in metronome beats, for both hands.
 * `rh`/`lh` are indexes into that hand's notes (and rests) as drawn in the
 * score; a step leaves one out when that hand has nothing new at that moment.
 * @returns {{ steps: Array<{ t: number, rh?: number, lh?: number }>, totalBeats: number }}
 */
export function getDrillTimeline(drill, key, scaleIntervals, options = {}) {
  const events = getHandEvents(drill, key, scaleIntervals, options);
  return { steps: stepsFromEvents(events), totalBeats: events.totalBeats };
}

/** Merge both hands' events into one list of moments, in time order. */
export function stepsFromEvents({ rightHand, leftHand }) {
  /** @type {Map<number, { t: number, rh?: number, lh?: number }>} */
  const byStart = new Map();
  const add = (events, hand) => events.forEach((e, i) => {
    const at = Math.round(e.t * 1000);
    const step = byStart.get(at) ?? { t: e.t };
    step[hand] = i;
    byStart.set(at, step);
  });
  add(rightHand, 'rh');
  add(leftHand, 'lh');
  return [...byStart.values()].sort((a, b) => a.t - b.t);
}

/**
 * Fingering for a Hanon-style exercise, one finger (1 = thumb) per note of
 * the full exercise and per hand, or null when it cannot be told from the
 * pattern alone. These exercises keep the hand in one position: either five
 * neighbouring notes, or a sixth with the stretch between thumb and index.
 * @returns {{ rh: number[], lh: number[] } | null}
 */
export function getFingering(drill) {
  if (!drill || drill.type !== 'hanon-style' || drill.reverse || drill.fingering === false) return null;
  const { pattern, repeats = 8 } = drill;
  const lo = Math.min(...pattern);
  const hi = Math.max(...pattern);
  if (lo < 0) return null;
  /** @type {(d: number) => number} */
  let finger;
  if (hi <= 4) finger = (d) => d + 1;
  else if (hi === 5 && !pattern.includes(1)) finger = (d) => (d === 0 ? 1 : d);
  else return null;
  const up = pattern.map(finger);
  const down = up.map((f) => 6 - f);
  const rh = [];
  const lh = [];
  for (let rep = 0; rep < repeats; rep++) { rh.push(...up); lh.push(...down); }
  for (let rep = 0; rep < repeats; rep++) { rh.push(...down); lh.push(...up); }
  return { rh, lh };
}

/**
 * A song as ABC notation. Written without a key signature: every accidental
 * is spelled out (and cancelled) bar by bar, so any transposition is correct.
 */
export function songToAbc(song, key, options = {}) {
  const { noteNames = true } = options;
  const { rightHand, leftHand } = getSongHands(song, key);
  const [num, den] = song.meter.split('/').map(Number);
  const barUnits = (num * 16) / den;
  const pickup = song.pickup || 0;
  // Beam by the beat; in x/8 metres that is three eighths, however the
  // metronome is counting.
  const beam = den === 8 ? 6 : song.beat || 4;

  const voice = (events) => {
    let out = '';
    const speller = abcSpeller();
    const pitch = ({ midi, flat }) => speller.pitch(midi, flat);
    events.forEach((e, i) => {
      const len = e.units === 1 ? '' : String(e.units);
      if (e.rest) {
        out += 'z' + len;
      } else {
        const label = noteNames ? `"_${e.notes.map((n) => n.label).join(' ')}"` : '';
        const body = e.notes.map((n) => pitch(n)).join('');
        out += label + (e.notes.length > 1 ? `[${body}]` : body) + len;
      }
      const end = e.start + e.units;
      if (i === events.length - 1) return;
      const sinceBar = pickup ? end - pickup : end;
      if (sinceBar >= 0 && sinceBar % barUnits === 0) {
        out += ' | ';
        speller.barline();
      } else if (end % beam === 0) {
        out += ' ';
      }
    });
    return out + ' |]';
  };

  return [
    'X:1',
    `T:${song.name}`,
    '%%annotationfont Courier 9',
    `M:${song.meter}`,
    'L:1/16',
    '%%staves {RH LH}',
    'V:RH clef=treble name="R.H."',
    'V:LH clef=bass name="L.H."',
    'K:C',
    `[V:RH] ${voice(rightHand)}`,
    `[V:LH] ${voice(leftHand)}`,
  ].join('\n');
}

// Get drills by category
export function getDrillsByCategory(category) {
  const allDrills = [
    ...basicExercises,
    ...chordProgressions,
    ...arpeggios,
    ...songs.map((s) => ({ ...s, category: 'songs', type: 'song' })),
  ];
  if (category) {
    return allDrills.filter(d => d.category === category);
  }
  return allDrills;
}

// Categories
export const categories = [
  { id: 'basic-exercises', name: 'Basic Exercises', description: 'Finger independence and strength (Hanon, etc.)' },
  { id: 'chord-progressions', name: 'Chord Progressions', description: 'Common chord progressions in all keys' },
  { id: 'arpeggios', name: 'Arpeggios', description: 'Broken chord patterns and arpeggio exercises' },
  { id: 'songs', name: 'Songs', description: 'Well-known public-domain pieces in beginner and intermediate arrangements' },
];

export { NOTE_NAMES, NOTE_NAMES_FLAT, FLAT_KEYS };

/**
 * Convert duration value to ABC notation
 * @param {number} duration - 1=whole, 2=half, 4=quarter, 8=eighth, 16=sixteenth
 * @returns {string}
 */
function durationToAbc(duration) {
  // Default unit length is 1/8 in our ABC
  switch (duration) {
    case 1: return '8';   // whole note = 8 eighth notes
    case 2: return '4';   // half note = 4 eighth notes
    case 4: return '2';   // quarter note = 2 eighth notes
    case 8: return '';    // eighth note = 1 (default)
    case 16: return '/2'; // sixteenth = half of eighth
    case 32: return '/4'; // thirty-second
    default: return '';
  }
}

/**
 * Convert a chord progression to ABC notation string with grand staff
 * @param {object} drill - chord progression drill
 * @param {string} key - target key
 * @param {string[]} scaleIntervals - scale intervals
 * @param {object} options
 * @returns {string} - ABC notation string
 */
export function chordProgressionToAbc(drill, key, scaleIntervals, options = {}) {
  const { 
    octave = 4, 
    showFullExercise = false,
    barsToShow = 4,
    noteNames = true
  } = options;
  const label = (midis) => noteNames ? noteLabel(midis, useFlats) : '';
  
  const useFlats = FLAT_KEYS.includes(key);
  // Chord progressions use chromatic transposition, not scale intervals
  const rootIndex = getNoteIndex(key);
  
  const chordEvents = expandChordProgression(drill, showFullExercise ? undefined : barsToShow);
  const duration = drill.duration || 4;
  const durationAbc = durationToAbcInternal(duration);
  
  // Build ABC header
  const rh = abcSpeller();
  const lh = abcSpeller();
  let abc = `X:1\n`;
  abc += `T:${drill.name}\n`;
  abc += `%%annotationfont Courier 9\n`;
  abc += `M:4/4\n`;
  abc += `L:1/4\n`;
  abc += `%%staves {RH LH}\n`;
  abc += `V:RH clef=treble name="R.H."\n`;
  abc += `V:LH clef=bass name="L.H."\n`;
  abc += `K:C\n`;
  
  // Right hand (chord voicings)
  abc += `[V:RH] `;
  chordEvents.forEach((event, i) => {
    // Build chord notation [CEG] using chromatic semitone offsets
    const midis = event.voicing.map(semitoneOffset => (octave + 1) * 12 + rootIndex + semitoneOffset);
    // Chromatic transposition: just add root key offset to semitone offset
    const notes = midis.map(midi => rh.pitch(midi, useFlats));
    abc += `${label(midis)}[${notes.join('')}]${durationAbc}`;
    
    // Add bar line every 4 beats in 4/4 time (1 chord per bar for quarter notes)
    const chordsPerBar = 4 / duration * 4; // duration 4 = 1 chord per bar, duration 2 = 0.5 chords per bar, etc.
    if ((i + 1) % chordsPerBar === 0 && i < chordEvents.length - 1) {
      abc += ' | ';
      rh.barline();
    } else {
      abc += ' ';
    }
  });
  abc += '|]\n';
  
  // Left hand (bass notes)
  const lhOctave = octave - 2;
  abc += `[V:LH] `;
  chordEvents.forEach((event, i) => {
    // Build bass note(s) using chromatic semitone offsets
    if (event.bass.length === 1) {
      const midi = (lhOctave + 1) * 12 + rootIndex + event.bass[0];
      abc += label([midi]) + lh.pitch(midi, useFlats) + durationAbc;
    } else {
      const midis = event.bass.map(semitoneOffset => (lhOctave + 1) * 12 + rootIndex + semitoneOffset);
      const notes = midis.map(midi => lh.pitch(midi, useFlats));
      abc += `${label(midis)}[${notes.join('')}]${durationAbc}`;
    }
    
    const chordsPerBar = 4 / duration * 4;
    if ((i + 1) % chordsPerBar === 0 && i < chordEvents.length - 1) {
      abc += ' | ';
      lh.barline();
    } else {
      abc += ' ';
    }
  });
  abc += '|]';
  
  return abc;
}

/**
 * ABC annotation placing the note name(s) under a note, e.g. "_C" or "_CEG".
 * @param {number[]} midis
 * @param {boolean} useFlats
 */
function noteLabel(midis, useFlats = false) {
  const names = useFlats ? NOTE_NAMES_FLAT : NOTE_NAMES;
  return `"_${midis.map((m) => names[m % 12]).join(midis.length > 1 ? ' ' : '')}"`;
}

/**
 * Internal helper - Convert duration value to ABC notation
 * @param {number} duration - 1=whole, 2=half, 4=quarter, 8=eighth, 16=sixteenth
 * @returns {string}
 */
function durationToAbcInternal(duration) {
  // Default unit length is 1/4 for chord progressions
  switch (duration) {
    case 1: return '4';   // whole note = 4 quarter notes
    case 2: return '2';   // half note = 2 quarter notes
    case 4: return '';    // quarter note = 1 (default)
    case 8: return '/2';  // eighth note = half of quarter
    case 16: return '/4'; // sixteenth
    default: return '';
  }
}

/**
 * Convert a drill to ABC notation string with grand staff (both hands)
 * @param {object} drill - drill object
 * @param {string} key - target key
 * @param {string[]} scaleIntervals - scale intervals
 * @param {object} options
 * @returns {string} - ABC notation string
 */
export function drillToAbc(drill, key, scaleIntervals, options = {}) {
  if (drill.type === 'song') {
    return songToAbc(drill, key, options);
  }
  // Delegate to specialized function for chord progressions
  if (drill.type === 'chord-progression') {
    return chordProgressionToAbc(drill, key, scaleIntervals, options);
  }
  const { 
    octave = 4, 
    showFullExercise = false,
    barsToShow = 4,
    noteNames = true,
    fingering = false,
    rhythm = 'straight'
  } = options;
  
  const useFlats = FLAT_KEYS.includes(key);
  const scaleOffsets = buildScaleOffsets(scaleIntervals);
  const label = (midi) => noteNames ? noteLabel([midi], useFlats) : '';
  const fingers = fingering && showFullExercise ? getFingering(drill) : null;
  const finger = (hand, i) => fingers ? `!${fingers[hand][i]}!` : '';
  // Dotted pairs: three quarters of a beat, then one quarter (or the reverse).
  const dotted = rhythm !== 'straight' && supportsRhythm(drill);
  const lengthOf = (i) => !dotted
    ? durationAbc
    : (i % 2 === 0) === (rhythm === 'long-short') ? '3/2' : '/2';
  
  // Get the pattern or expanded notes
  let degrees;
  if (showFullExercise) {
    if (drill.type === 'hanon-style') {
      degrees = expandHanonStyle(drill);
    } else if (drill.type === 'scale-sequence') {
      degrees = expandScaleSequence(drill);
    } else {
      degrees = drill.notes || drill.pattern;
    }
  } else {
    // Just show specified number of bars
    if (drill.type === 'hanon-style') {
      // Use expandHanonStyle with barsToShow to get proper ascending + descending
      degrees = expandHanonStyle(drill, barsToShow);
    } else if (drill.type === 'scale-sequence') {
      degrees = expandScaleSequence(drill);
      const patternLength = drill.pattern.length;
      degrees = degrees.slice(0, patternLength * barsToShow);
    } else {
      const pattern = drill.pattern || drill.notes;
      const patternLength = pattern.length;
      degrees = pattern.slice(0, patternLength * barsToShow);
    }
  }
  
  const duration = drill.duration || 8;
  const durationAbc = durationToAbc(duration);
  
  // Build ABC header with grand staff
  const patternLength = drill.pattern?.length || 8;
  const speller = abcSpeller();
  let abc = `X:1\n`;
  abc += `T:${drill.name}\n`;
  abc += `%%annotationfont Courier 9\n`;
  abc += `M:${meterFor(patternLength, duration)}\n`;
  abc += `L:1/8\n`;
  abc += `%%staves {RH LH}\n`;
  abc += `V:RH clef=treble name="R.H."\n`;
  abc += `V:LH clef=bass name="L.H."\n`;
  abc += `K:C\n`;
  
  // Build right hand notes (octave 4)
  const beamGroup = 4; // Beam in groups of four
  
  abc += `[V:RH] `;
  let noteCount = 0;
  degrees.forEach((degree, i) => {
    const semitones = degreeToSemitones(degree, scaleOffsets);
    const midi = (octave + 1) * 12 + getNoteIndex(key) + semitones;
    const abcNote = speller.pitch(midi, useFlats);
    
    abc += label(midi) + finger('rh', i) + abcNote + lengthOf(i);
    noteCount++;
    
    // Add bar line every patternLength notes (8 eighths for Hanon = one 4/4 bar)
    if (noteCount % patternLength === 0 && i < degrees.length - 1) {
      abc += ' | ';
      speller.barline();
    } else if (noteCount % beamGroup === 0) {
      // Add space between beam groups (every 4 notes = one beat)
      abc += ' ';
    }
    // No space within beam group - notes will be beamed together
  });
  abc += '|]\n';
  
  // Build left hand notes (one octave lower)
  const leftOctave = octave - 1;
  speller.barline();
  abc += `[V:LH] `;
  noteCount = 0;
  degrees.forEach((degree, i) => {
    const semitones = degreeToSemitones(degree, scaleOffsets);
    const midi = (leftOctave + 1) * 12 + getNoteIndex(key) + semitones;
    const abcNote = speller.pitch(midi, useFlats);
    
    abc += label(midi) + finger('lh', i) + abcNote + lengthOf(i);
    noteCount++;
    
    if (noteCount % patternLength === 0 && i < degrees.length - 1) {
      abc += ' | ';
      speller.barline();
    } else if (noteCount % beamGroup === 0) {
      abc += ' ';
    }
  });
  abc += '|]';
  
  return abc;
}

/**
 * Get ABC for just the base pattern (one bar) with grand staff
 * @param {object} drill 
 * @param {string} key 
 * @param {string[]} scaleIntervals 
 * @param {number} octave 
 * @returns {string}
 */
export function patternToAbc(drill, key, scaleIntervals, octave = 4) {
  const useFlats = FLAT_KEYS.includes(key);
  const scaleOffsets = buildScaleOffsets(scaleIntervals);
  const pattern = drill.pattern || drill.notes;
  const duration = drill.duration || 8;
  const durationAbc = durationToAbc(duration);
  
  const speller = abcSpeller();
  let abc = `X:1\n`;
  abc += `T:${drill.name} - Pattern\n`;
  abc += `M:${meterFor(pattern.length, duration)}\n`;
  abc += `L:1/8\n`;
  abc += `%%staves {RH LH}\n`;
  abc += `V:RH clef=treble name="R.H."\n`;
  abc += `V:LH clef=bass name="L.H."\n`;
  abc += `K:C\n`;
  
  // Right hand - beam in groups of 4
  const beamGroup = 4;
  abc += `[V:RH] `;
  pattern.forEach((degree, i) => {
    const semitones = degreeToSemitones(degree, scaleOffsets);
    const midi = (octave + 1) * 12 + getNoteIndex(key) + semitones;
    const abcNote = speller.pitch(midi, useFlats);
    abc += abcNote + durationAbc;
    if ((i + 1) % beamGroup === 0 && i < pattern.length - 1) {
      abc += ' ';
    }
  });
  abc += '|]\n';
  
  // Left hand (one octave lower)
  const leftOctave = octave - 1;
  speller.barline();
  abc += `[V:LH] `;
  pattern.forEach((degree, i) => {
    const semitones = degreeToSemitones(degree, scaleOffsets);
    const midi = (leftOctave + 1) * 12 + getNoteIndex(key) + semitones;
    const abcNote = speller.pitch(midi, useFlats);
    abc += abcNote + durationAbc;
    if ((i + 1) % beamGroup === 0 && i < pattern.length - 1) {
      abc += ' ';
    }
  });
  abc += '|]';
  
  return abc;
}

export default {
  drills,
  categories,
  getDrillsByCategory,
  getDrillNotes,
  getDrillNotesForBothHands,
  getDrillPattern,
  getDrillBars,
  buildScaleOffsets,
  transposeDegree,
  formatNotesAsString,
  formatNoteNames,
  expandHanonStyle,
  expandChordProgression,
  getChordProgressionNotes,
  drillToAbc,
  chordProgressionToAbc,
  patternToAbc
};
