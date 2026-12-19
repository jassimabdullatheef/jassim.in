// Small music-theory helpers shared by the Scale Pro views.

export const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

const STEPS = { H: 1, W: 2, "W+H": 3 };

/**
 * Notes of a scale, one octave, root included at both ends.
 * @param {string} key
 * @param {string[]} intervals
 * @returns {Array<{ name: string, semitones: number, degree: number }>}
 */
export function scaleNotes(key, intervals) {
  const root = NOTES.indexOf(key);
  if (root === -1) return [];
  let semitones = 0;
  const out = [{ name: NOTES[root], semitones: 0, degree: 0 }];
  intervals.forEach((step, i) => {
    semitones += STEPS[/** @type {keyof typeof STEPS} */ (step)] ?? 0;
    out.push({ name: NOTES[(root + semitones) % 12], semitones, degree: i + 1 });
  });
  return out;
}

/** @param {string} name */
export const slug = (name) =>
  name.toLowerCase().replace(/#/g, "-sharp").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** @param {string} key @param {string} scaleName */
export const completionKey = (key, scaleName) => `${key}-${scaleName}`;

/**
 * For a mode of the major scale: the major key that shares its notes.
 * @param {string} key
 * @param {number} modeDegree 1 (Ionian) … 7 (Locrian)
 */
export function parentMajor(key, modeDegree) {
  const majorOffsets = [0, 2, 4, 5, 7, 9, 11];
  const root = NOTES.indexOf(key);
  return NOTES[(root - majorOffsets[modeDegree - 1] + 12) % 12];
}

export const ORDINALS = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th"];
