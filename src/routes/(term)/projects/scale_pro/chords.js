// Chord library for Scale Pro: chord shapes, and which of them fit a scale.
import { NOTES } from "./theory.js";

/**
 * Chord shapes as semitones above the root. `formula` is the same thing in
 * scale-degree terms; `sound` is a one-line description of the colour.
 */
export const CHORD_TYPES = [
  { id: "maj", suffix: "", name: "major", semitones: [0, 4, 7], formula: "1 3 5", sound: "bright, stable, resolved", size: 3 },
  { id: "min", suffix: "m", name: "minor", semitones: [0, 3, 7], formula: "1 b3 5", sound: "sad, soft, serious", size: 3 },
  { id: "dim", suffix: "dim", name: "diminished", semitones: [0, 3, 6], formula: "1 b3 b5", sound: "tense, unstable, wants to move", size: 3 },
  { id: "aug", suffix: "aug", name: "augmented", semitones: [0, 4, 8], formula: "1 3 #5", sound: "eerie, suspended, unresolved", size: 3 },
  { id: "sus4", suffix: "sus4", name: "suspended 4th", semitones: [0, 5, 7], formula: "1 4 5", sound: "held breath, wants to fall to major", size: 3 },
  { id: "sus2", suffix: "sus2", name: "suspended 2nd", semitones: [0, 2, 7], formula: "1 2 5", sound: "open, airy, neither major nor minor", size: 3 },
  { id: "maj7", suffix: "maj7", name: "major 7th", semitones: [0, 4, 7, 11], formula: "1 3 5 7", sound: "lush, dreamy, relaxed", size: 4 },
  { id: "7", suffix: "7", name: "dominant 7th", semitones: [0, 4, 7, 10], formula: "1 3 5 b7", sound: "bluesy, restless, pulls toward home", size: 4 },
  { id: "m7", suffix: "m7", name: "minor 7th", semitones: [0, 3, 7, 10], formula: "1 b3 5 b7", sound: "mellow, soulful, smooth", size: 4 },
  { id: "mmaj7", suffix: "m(maj7)", name: "minor major 7th", semitones: [0, 3, 7, 11], formula: "1 b3 5 7", sound: "mysterious, film-noir, uneasy", size: 4 },
  { id: "m7b5", suffix: "m7b5", name: "half-diminished", semitones: [0, 3, 6, 10], formula: "1 b3 b5 b7", sound: "yearning, fragile, unsettled", size: 4 },
  { id: "dim7", suffix: "dim7", name: "diminished 7th", semitones: [0, 3, 6, 9], formula: "1 b3 b5 6", sound: "dramatic, suspenseful, very tense", size: 4 },
  { id: "7s5", suffix: "7#5", name: "augmented 7th", semitones: [0, 4, 8, 10], formula: "1 3 #5 b7", sound: "restless, hazy, about to tip over", size: 4 },
  { id: "maj7s5", suffix: "maj7#5", name: "augmented major 7th", semitones: [0, 4, 8, 11], formula: "1 3 #5 7", sound: "floating, strange, luminous", size: 4 },
  { id: "6", suffix: "6", name: "major 6th", semitones: [0, 4, 7, 9], formula: "1 3 5 6", sound: "warm, vintage, content", size: 4 },
  { id: "m6", suffix: "m6", name: "minor 6th", semitones: [0, 3, 7, 9], formula: "1 b3 5 6", sound: "dark but sweet, smoky", size: 4 },
  { id: "7sus4", suffix: "7sus4", name: "dominant 7th suspended", semitones: [0, 5, 7, 10], formula: "1 4 5 b7", sound: "open, expectant, gospel-like", size: 4 },
];

const BY_ID = new Map(CHORD_TYPES.map((t) => [t.id, t]));
/** @param {string} id */
export const chordType = (id) => BY_ID.get(id) ?? CHORD_TYPES[0];

/** @param {string} root @param {{ suffix: string }} type */
export const chordName = (root, type) => root + type.suffix;

/**
 * The actual keys of a chord in root position, starting in octave 3.
 * @param {string} root
 * @param {{ semitones: number[], formula: string }} type
 */
export function chordNotes(root, type) {
  const r = NOTES.indexOf(root);
  const degrees = type.formula.split(" ");
  return type.semitones.map((s, i) => ({
    note: NOTES[(r + s) % 12],
    octave: 3 + Math.floor((r + s) / 12),
    degree: degrees[i],
  }));
}

/**
 * Does every note of the chord belong to the scale?
 * @param {string} root
 * @param {{ semitones: number[] }} type
 * @param {Set<string>} scaleSet pitch classes of the scale
 */
export function fitsScale(root, type, scaleSet) {
  const r = NOTES.indexOf(root);
  return type.semitones.every((s) => scaleSet.has(NOTES[(r + s) % 12]));
}

/**
 * Roman numeral for a chord built on a scale degree: case follows the third,
 * with ° for diminished and + for augmented.
 * @param {string} degree e.g. "b3"
 * @param {{ semitones: number[] } | undefined} triad
 */
export function romanNumeral(degree, triad) {
  const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];
  const m = /^([b#]*)(\d)$/.exec(degree);
  if (!m) return degree;
  let numeral = ROMAN[+m[2] - 1] ?? m[2];
  let mark = "";
  if (triad) {
    const minorThird = triad.semitones[1] === 3;
    if (minorThird) numeral = numeral.toLowerCase();
    if (triad.semitones[2] === 6) mark = "°";
    if (triad.semitones[2] === 8) mark = "+";
  }
  return m[1] + numeral + mark;
}

/**
 * For each note of the scale, the chords that can be built on it using only
 * notes of the scale. The first triad and first seventh found are the ones a
 * player would normally reach for; the rest are listed as extras.
 * @param {Array<{ name: string }>} notes scale notes (root repeated at the top)
 * @param {string[]} degrees degree label per scale note
 */
export function chordsInScale(notes, degrees) {
  const unique = notes.slice(0, degrees.length);
  const scaleSet = new Set(unique.map((n) => n.name));
  return unique.map((n, i) => {
    const fitting = CHORD_TYPES.filter((t) => fitsScale(n.name, t, scaleSet));
    const triad = fitting.find((t) => t.size === 3);
    const seventh = fitting.find((t) => t.size === 4);
    return {
      root: n.name,
      degree: degrees[i],
      numeral: romanNumeral(degrees[i], triad),
      triad,
      seventh,
      extras: fitting.filter((t) => t !== triad && t !== seventh),
    };
  });
}
