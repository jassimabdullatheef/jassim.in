// Fretted instruments for Scale Pro: tunings, note lookup and chord shapes.
import { NOTES } from "./theory.js";

/** Strings are listed from the lowest-numbered pitch side as written in tab:
 *  index 0 is the string drawn at the bottom of a tab staff. */
export const INSTRUMENTS = {
  keyboard: { id: "keyboard", name: "keyboard" },
  guitar: {
    id: "guitar",
    name: "guitar",
    tuning: "E A D G B E",
    strings: [
      { note: "E", octave: 2 },
      { note: "A", octave: 2 },
      { note: "D", octave: 3 },
      { note: "G", octave: 3 },
      { note: "B", octave: 3 },
      { note: "E", octave: 4 },
    ],
    frets: 12,
    inlays: [3, 5, 7, 9, 12],
    // A guitar chord shape puts the root in the bass.
    rootInBass: true,
    minStrings: 4,
  },
  ukulele: {
    id: "ukulele",
    name: "ukulele",
    tuning: "G C E A",
    // Standard re-entrant tuning: the G string is higher than the C.
    strings: [
      { note: "G", octave: 4 },
      { note: "C", octave: 4 },
      { note: "E", octave: 4 },
      { note: "A", octave: 4 },
    ],
    frets: 12,
    inlays: [5, 7, 10, 12],
    rootInBass: false,
    minStrings: 4,
  },
};

export const INSTRUMENT_IDS = ["keyboard", "guitar", "ukulele"];

/**
 * @param {{ note: string, octave: number }} string
 * @param {number} fret
 */
export function noteAt(string, fret) {
  const pitch = NOTES.indexOf(string.note) + fret;
  return { note: NOTES[pitch % 12], octave: string.octave + Math.floor(pitch / 12) };
}

/**
 * Find a playable shape for a chord: one fret (or null for a muted string)
 * per string. Searches every four-fret hand position, open strings allowed,
 * and keeps the most comfortable shape that contains every chord tone.
 * @param {"guitar" | "ukulele"} instrumentId
 * @param {string} root
 * @param {number[]} semitones chord tones above the root
 * @returns {(number | null)[] | null}
 */
export function findVoicing(instrumentId, root, semitones) {
  const inst = INSTRUMENTS[instrumentId];
  if (!inst?.strings) return null;
  const rootPc = NOTES.indexOf(root);
  const tones = new Set(semitones.map((s) => (rootPc + s) % 12));
  const open = inst.strings.map((s) => NOTES.indexOf(s.note));
  const n = inst.strings.length;

  /** @type {{ shape: (number | null)[], score: number } | null} */
  let best = null;

  for (let pos = 1; pos <= inst.frets - 3; pos++) {
    // Frets each string may use in this hand position.
    const options = open.map((o) => {
      /** @type {(number | null)[]} */
      const frets = [];
      if (tones.has(o % 12)) frets.push(0);
      for (let f = pos; f <= pos + 3; f++) if (tones.has((o + f) % 12)) frets.push(f);
      frets.push(null);
      return frets;
    });

    /** @type {(number | null)[]} */
    const shape = new Array(n).fill(null);
    const walk = (/** @type {number} */ i) => {
      if (i === n) {
        const score = scoreShape(shape);
        if (score !== null && (!best || score < best.score)) best = { shape: [...shape], score };
        return;
      }
      for (const f of options[i]) {
        shape[i] = f;
        walk(i + 1);
      }
    };
    walk(0);
  }

  /** @param {(number | null)[]} shape */
  function scoreShape(shape) {
    const first = shape.findIndex((f) => f !== null);
    if (first === -1) return null;
    // Muted strings only below the bass note, never in the middle or on top.
    if (shape.slice(first).some((f) => f === null)) return null;
    const sounding = n - first;
    if (sounding < inst.minStrings) return null;
    if (inst.rootInBass && (open[first] + /** @type {number} */ (shape[first])) % 12 !== rootPc) return null;
    const covered = new Set(shape.map((f, i) => (f === null ? -1 : (open[i] + f) % 12)));
    for (const t of tones) if (!covered.has(t)) return null;

    const fretted = /** @type {number[]} */ (shape.filter((f) => f !== null && f > 0));
    const lowest = fretted.length ? Math.min(...fretted) : 0;
    const usesOpen = shape.some((f) => f === 0);
    // Without open strings the lowest fret can be barred with one finger.
    const atLowest = fretted.filter((f) => f === lowest).length;
    const fingers = usesOpen || atLowest < 2 ? fretted.length : 1 + (fretted.length - atLowest);
    if (fingers > 4) return null;
    const highest = fretted.length ? Math.max(...fretted) : 0;
    // Open strings belong to open-position chords only.
    if (usesOpen && highest > 3) return null;
    const stretch = highest - lowest;

    // Lower is better: near the nut, few muted strings, few fingers, a small
    // stretch, and as many strings ringing as possible.
    return lowest + first * 1.5 + fingers * 0.5 + stretch * 1.5 - sounding;
  }

  return best ? /** @type {any} */ (best).shape : null;
}
