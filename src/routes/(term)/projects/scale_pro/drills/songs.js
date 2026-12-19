/**
 * Songs: short, well-known public-domain pieces in simple two-hand
 * arrangements.
 *
 * Each hand is a string of tokens, `Note:length`, where length is counted in
 * sixteenth notes (4 = quarter, 8 = half, 6 = dotted quarter…):
 *   E5:1          a single note
 *   B3+D4+F#4:8   a chord
 *   r:2           a rest
 *   |             bar line (optional, only there to make the source readable)
 * Notes are written in the piece's own key (`tonic`); the app transposes them
 * to whichever key is selected. No note may cross a bar line.
 *
 * `beat` is the length of one metronome beat in sixteenths and `bpm` the
 * usual performance tempo in those beats; choosing a song sets the metronome
 * to `meter` and `bpm`.
 */

// Bach's Prelude in C is one five-note broken chord per bar, played twice:
// the left hand takes the two lowest notes, the right hand repeats the rest.
const preludeBar = (/** @type {string} */ chord) => {
  const [a, b, c, d, e] = chord.split(" ");
  const half = () => `r:2 ${c}:1 ${d}:1 ${e}:1 ${c}:1 ${d}:1 ${e}:1`;
  return { rh: `${half()} ${half()}`, lh: `${a}:1 ${b}:7 ${a}:1 ${b}:7` };
};
const PRELUDE_CHORDS = [
  "C4 E4 G4 C5 E5", "C4 D4 A4 D5 F5", "B3 D4 G4 D5 F5", "C4 E4 G4 C5 E5",
  "C4 E4 A4 E5 A5", "C4 D4 F#4 A4 D5", "B3 D4 G4 D5 G5", "B3 C4 E4 G4 C5",
  "A3 C4 E4 G4 C5", "D3 A3 D4 F#4 C5", "G3 B3 D4 G4 B4", "G3 Bb3 E4 G4 C#5",
  "F3 A3 D4 A4 D5", "F3 Ab3 D4 F4 B4", "E3 G3 C4 G4 C5", "E3 F3 A3 C4 F4",
  "D3 F3 A3 C4 F4", "G2 D3 G3 B3 F4", "C3 E3 G3 C4 E4", "C3 G3 Bb3 C4 E4",
  "F2 F3 A3 C4 E4", "F#2 C3 A3 C4 Eb4", "Ab2 F3 B3 C4 D4", "G2 F3 G3 B3 D4",
  "G2 E3 G3 C4 E4", "G2 D3 G3 C4 F4", "G2 D3 G3 B3 F4", "G2 Eb3 A3 C4 F#4",
  "G2 E3 G3 C4 G4", "G2 D3 G3 C4 F4", "G2 D3 G3 B3 F4", "C2 C3 G3 Bb3 E4",
].map(preludeBar);
const PRELUDE_RH =
  PRELUDE_CHORDS.map((b) => b.rh).join(" | ") +
  ` | r:2 F3:1 A3:1 C4:1 F4:1 C4:1 A3:1 C4:1 A3:1 F3:1 A3:1 F3:1 D3:1 F3:1 D3:1
    | r:2 G4:1 B4:1 D5:1 F5:1 D5:1 B4:1 D5:1 B4:1 G4:1 B4:1 D4:1 F4:1 E4:1 D4:1
    | E4+G4+C5:16`;
const PRELUDE_LH =
  PRELUDE_CHORDS.map((b) => b.lh).join(" | ") +
  ` | C2:1 C3:15 | C2:1 B2:15 | C2+C3:16`;

// Left-hand patterns for the three-chord songs, one bar each.
const WALTZ = { C: "C3:4 E3:4 G3:4", G: "G2:4 B2:4 D3:4", F: "F2:4 A2:4 C3:4", D: "D3:4 F#3:4 A3:4" };
const waltz = (/** @type {string} */ chords) =>
  chords.split(" ").map((c) => WALTZ[/** @type {keyof typeof WALTZ} */ (c)]).join(" | ");
const SIX8 = { C: "C3:2 E3:2 G3:2 C3:2 E3:2 G3:2", G: "G2:2 B2:2 D3:2 G2:2 B2:2 D3:2", F: "F2:2 A2:2 C3:2 F2:2 A2:2 C3:2" };
const six8 = (/** @type {string} */ chords) =>
  chords.split(" ").map((c) => SIX8[/** @type {keyof typeof SIX8} */ (c)]).join(" | ");


export default [
  {
    id: "song-twinkle",
    name: "Twinkle Twinkle Little Star",
    composer: "Traditional (French melody, 18th c.)",
    level: "beginner",
    complete: true,
    tonic: "C",
    mode: "major",
    meter: "4/4",
    beat: 4,
    bpm: 100,
    description: "Only quarter and half notes, and the right hand stays in one position apart from a single stretch up to A.",
    rh: `C4:4 C4:4 G4:4 G4:4 | A4:4 A4:4 G4:8 | F4:4 F4:4 E4:4 E4:4 | D4:4 D4:4 C4:8 |
         G4:4 G4:4 F4:4 F4:4 | E4:4 E4:4 D4:8 | G4:4 G4:4 F4:4 F4:4 | E4:4 E4:4 D4:8 |
         C4:4 C4:4 G4:4 G4:4 | A4:4 A4:4 G4:8 | F4:4 F4:4 E4:4 E4:4 | D4:4 D4:4 C4:8`,
    lh: `C3:16 | F3:8 C3:8 | F3:8 C3:8 | G2:8 C3:8 |
         C3:8 F3:8 | C3:8 G2:8 | C3:8 F3:8 | C3:8 G2:8 |
         C3:16 | F3:8 C3:8 | F3:8 C3:8 | G2:8 C3:8`,
  },
  {
    id: "song-mary",
    name: "Mary Had a Little Lamb",
    composer: "Traditional (Lowell Mason, 1830)",
    level: "beginner",
    complete: true,
    tonic: "C",
    mode: "major",
    meter: "4/4",
    beat: 4,
    bpm: 100,
    description: "Four notes in the right hand and two bass notes in the left. A good first piece for playing hands together.",
    rh: `E4:4 D4:4 C4:4 D4:4 | E4:4 E4:4 E4:8 | D4:4 D4:4 D4:8 | E4:4 G4:4 G4:8 |
         E4:4 D4:4 C4:4 D4:4 | E4:4 E4:4 E4:4 E4:4 | D4:4 D4:4 E4:4 D4:4 | C4:16`,
    lh: `C3:16 | C3:16 | G2:16 | C3:16 | C3:16 | C3:16 | G2:16 | C3:16`,
  },
  {
    id: "song-ode-to-joy",
    name: "Ode to Joy",
    composer: "Ludwig van Beethoven (Symphony No. 9, 1824)",
    level: "beginner",
    complete: true,
    tonic: "C",
    mode: "major",
    meter: "4/4",
    beat: 4,
    bpm: 120,
    description: "The whole sixteen-bar theme. Stepwise melody within five notes; the third line dips down to a low G.",
    rh: `E4:4 E4:4 F4:4 G4:4 | G4:4 F4:4 E4:4 D4:4 | C4:4 C4:4 D4:4 E4:4 | E4:6 D4:2 D4:8 |
         E4:4 E4:4 F4:4 G4:4 | G4:4 F4:4 E4:4 D4:4 | C4:4 C4:4 D4:4 E4:4 | D4:6 C4:2 C4:8 |
         D4:4 D4:4 E4:4 C4:4 | D4:4 E4:2 F4:2 E4:4 C4:4 | D4:4 E4:2 F4:2 E4:4 D4:4 | C4:4 D4:4 G3:8 |
         E4:4 E4:4 F4:4 G4:4 | G4:4 F4:4 E4:4 D4:4 | C4:4 C4:4 D4:4 E4:4 | D4:6 C4:2 C4:8`,
    lh: `C3:16 | G2:16 | C3:16 | G2:16 | C3:16 | G2:16 | C3:16 | G2:8 C3:8 |
         G2:8 C3:8 | G2:8 C3:8 | G2:16 | C3:4 D3:4 G2:8 |
         C3:16 | G2:16 | C3:16 | G2:8 C3:8`,
  },
  {
    id: "song-jingle-bells",
    name: "Jingle Bells",
    composer: "James Lord Pierpont (1857)",
    level: "beginner",
    complete: true,
    tonic: "C",
    mode: "major",
    meter: "4/4",
    beat: 4,
    bpm: 120,
    description: "Verse and chorus. Lots of repeated notes, so it is good practice for an even, relaxed hand; watch the dotted rhythms.",
    rh: `G3:4 E4:4 D4:4 C4:4 | G3:12 G3:2 G3:2 | G3:4 E4:4 D4:4 C4:4 | A3:16 |
         A3:4 F4:4 E4:4 D4:4 | B3:16 | G4:4 G4:4 F4:4 D4:4 | E4:16 |
         G3:4 E4:4 D4:4 C4:4 | G3:16 | G3:4 E4:4 D4:4 C4:4 | A3:12 A3:4 |
         A3:4 F4:4 E4:4 D4:4 | G4:4 G4:4 G4:4 G4:4 | A4:4 G4:4 F4:4 D4:4 | C4:8 r:8 |
         E4:4 E4:4 E4:8 | E4:4 E4:4 E4:8 | E4:4 G4:4 C4:6 D4:2 | E4:16 |
         F4:4 F4:4 F4:6 F4:2 | F4:4 E4:4 E4:4 E4:2 E4:2 | E4:4 D4:4 D4:4 E4:4 | D4:8 G4:8 |
         E4:4 E4:4 E4:8 | E4:4 E4:4 E4:8 | E4:4 G4:4 C4:6 D4:2 | E4:16 |
         F4:4 F4:4 F4:6 F4:2 | F4:4 E4:4 E4:4 E4:2 E4:2 | G4:4 G4:4 F4:4 D4:4 | C4:16`,
    lh: `C3:16 | C3:16 | C3:16 | F2:16 | F2:16 | G2:16 | G2:16 | C3:16 |
         C3:16 | C3:16 | C3:16 | F2:16 | F2:16 | G2:16 | G2:16 | C3:16 |
         C3:16 | C3:16 | C3:16 | C3:16 | F2:16 | C3:16 | D3:16 | G2:16 |
         C3:16 | C3:16 | C3:16 | C3:16 | F2:16 | C3:16 | G2:16 | C3:16`,
  },
  {
    id: "song-happy-birthday",
    name: "Happy Birthday to You",
    composer: "Patty & Mildred Hill (melody, 1893)",
    level: "beginner",
    complete: true,
    tonic: "C",
    mode: "major",
    meter: "3/4",
    beat: 4,
    bpm: 100,
    pickup: 4,
    description: "In three time with an upbeat. The melody reaches up an octave in the third line, so plan the hand shift.",
    rh: `G4:3 G4:1 | A4:4 G4:4 C5:4 | B4:8 G4:3 G4:1 | A4:4 G4:4 D5:4 | C5:8 G4:3 G4:1 |
         G5:4 E5:4 C5:4 | B4:4 A4:4 F5:3 F5:1 | E5:4 C5:4 D5:4 | C5:8`,
    lh: `r:4 | C3:12 | G2:12 | G2:12 | C3:12 | C3:12 | F3:12 | C3:8 G2:4 | C3:8`,
  },
  {
    id: "song-greensleeves",
    name: "Greensleeves",
    composer: "Traditional English (16th c.)",
    level: "beginner",
    complete: true,
    tonic: "A",
    mode: "minor",
    meter: "3/4",
    beat: 4,
    bpm: 108,
    pickup: 4,
    description: "Verse and chorus. A minor-key melody with a lilting long-short rhythm; the F sharp and G sharp give it its old, modal colour.",
    rh: `A4:4 | C5:8 D5:4 | E5:6 F#5:2 E5:4 | D5:8 B4:4 | G4:6 A4:2 B4:4 |
         C5:8 A4:4 | A4:6 G#4:2 A4:4 | B4:8 G#4:4 | E4:8 A4:4 |
         C5:8 D5:4 | E5:6 F#5:2 E5:4 | D5:8 B4:4 | G4:6 A4:2 B4:4 |
         C5:6 B4:2 A4:4 | G#4:6 F#4:2 G#4:4 | A4:12 | A4:12 |
         G5:12 | G5:6 F#5:2 E5:4 | D5:8 B4:4 | G4:6 A4:2 B4:4 |
         C5:8 A4:4 | A4:6 G#4:2 A4:4 | B4:8 G#4:4 | E4:12 |
         G5:12 | G5:6 F#5:2 E5:4 | D5:8 B4:4 | G4:6 A4:2 B4:4 |
         C5:6 B4:2 A4:4 | G#4:6 F#4:2 G#4:4 | A4:12 | A4:8`,
    lh: `r:4 | A2:12 | A2:12 | G2:12 | G2:12 | A2:12 | A2:12 | E2:12 | E2:12 |
         A2:12 | A2:12 | G2:12 | G2:12 | A2:12 | E2:12 | A2:12 | A2:12 |
         C3:12 | C3:12 | G2:12 | G2:12 | A2:12 | A2:12 | E2:12 | E2:12 |
         C3:12 | C3:12 | G2:12 | G2:12 | A2:12 | E2:12 | A2:12 | A2:8`,
  },
  {
    id: "song-fur-elise",
    name: "Für Elise (main section)",
    composer: "Ludwig van Beethoven (1810)",
    level: "intermediate",
    complete: false,
    covers: "The complete main (A) section, as it is played before and after each episode. The two contrasting episodes are not included.",
    tonic: "A",
    mode: "minor",
    meter: "3/8",
    beat: 2,
    bpm: 120,
    pickup: 2,
    description: "The hands pass the broken chords to each other, so aim for one unbroken line. The middle phrase brightens into C major before the theme returns.",
    rh: `E5:1 D#5:1 | E5:1 D#5:1 E5:1 B4:1 D5:1 C5:1 | A4:2 r:1 C4:1 E4:1 A4:1 |
         B4:2 r:1 E4:1 G#4:1 B4:1 | C5:2 r:1 E4:1 E5:1 D#5:1 |
         E5:1 D#5:1 E5:1 B4:1 D5:1 C5:1 | A4:2 r:1 C4:1 E4:1 A4:1 |
         B4:2 r:1 E4:1 C5:1 B4:1 | A4:2 r:1 B4:1 C5:1 D5:1 |
         E5:3 G4:1 F5:1 E5:1 | D5:3 F4:1 E5:1 D5:1 | C5:3 E4:1 D5:1 C5:1 |
         B4:2 r:1 E4:1 E5:1 r:1 | r:1 E5:1 E6:1 r:2 D#5:1 | E5:1 r:2 D#5:1 E5:1 D#5:1 |
         E5:1 D#5:1 E5:1 B4:1 D5:1 C5:1 | A4:2 r:1 C4:1 E4:1 A4:1 |
         B4:2 r:1 E4:1 G#4:1 B4:1 | C5:2 r:1 E4:1 E5:1 D#5:1 |
         E5:1 D#5:1 E5:1 B4:1 D5:1 C5:1 | A4:2 r:1 C4:1 E4:1 A4:1 |
         B4:2 r:1 E4:1 C5:1 B4:1 | A4:4`,
    lh: `r:2 | r:6 | A2:1 E3:1 A3:1 r:3 | E2:1 E3:1 G#3:1 r:3 | A2:1 E3:1 A3:1 r:3 |
         r:6 | A2:1 E3:1 A3:1 r:3 | E2:1 E3:1 G#3:1 r:3 | A2:1 E3:1 A3:1 r:3 |
         C3:1 G3:1 C4:1 r:3 | G2:1 G3:1 B3:1 r:3 | A2:1 E3:1 A3:1 r:3 |
         E2:1 E3:1 E4:1 r:3 | r:6 | r:6 |
         r:6 | A2:1 E3:1 A3:1 r:3 | E2:1 E3:1 G#3:1 r:3 | A2:1 E3:1 A3:1 r:3 |
         r:6 | A2:1 E3:1 A3:1 r:3 | E2:1 E3:1 G#3:1 r:3 | A2:1 E3:1 A3:2`,
  },
  {
    id: "song-minuet-in-g",
    name: "Minuet in G",
    composer: "Christian Petzold (from the Anna Magdalena Notebook, c. 1725)",
    level: "intermediate",
    complete: true,
    tonic: "G",
    mode: "major",
    meter: "3/4",
    beat: 4,
    bpm: 116,
    description: "Both halves, without the repeats. Long attributed to J. S. Bach. The left hand has its own melody rather than chords.",
    rh: `D5:4 G4:2 A4:2 B4:2 C5:2 | D5:4 G4:4 G4:4 | E5:4 C5:2 D5:2 E5:2 F#5:2 | G5:4 G4:4 G4:4 |
         C5:4 D5:2 C5:2 B4:2 A4:2 | B4:4 C5:2 B4:2 A4:2 G4:2 | F#4:4 G4:2 A4:2 B4:2 G4:2 | A4:12 |
         D5:4 G4:2 A4:2 B4:2 C5:2 | D5:4 G4:4 G4:4 | E5:4 C5:2 D5:2 E5:2 F#5:2 | G5:4 G4:4 G4:4 |
         C5:4 D5:2 C5:2 B4:2 A4:2 | B4:4 C5:2 B4:2 A4:2 G4:2 | A4:4 B4:2 A4:2 G4:2 F#4:2 | G4:12 |
         B5:4 G5:2 A5:2 B5:2 G5:2 | A5:4 D5:2 E5:2 F#5:2 D5:2 | G5:4 E5:2 F#5:2 G5:2 D5:2 | C#5:4 B4:2 C#5:2 A4:4 |
         A4:2 B4:2 C#5:2 D5:2 E5:2 F#5:2 | G5:4 F#5:4 E5:4 | F#5:4 A4:4 C#5:4 | D5:12 |
         D5:4 G4:2 F#4:2 G4:4 | E5:4 G4:2 F#4:2 G4:4 | D5:4 C5:4 B4:4 | A4:2 G4:2 F#4:2 G4:2 A4:4 |
         D4:2 E4:2 F#4:2 G4:2 A4:2 B4:2 | C5:4 B4:4 A4:4 | B4:2 D5:2 G4:4 F#4:4 | G4:12`,
    lh: `G3:8 A3:4 | B3:12 | C4:12 | B3:12 | A3:12 | G3:12 | D4:4 B3:4 G3:4 | D4:4 D3:2 C4:2 B3:2 A3:2 |
         B3:8 A3:4 | G3:4 B3:4 G3:4 | C4:12 | B3:4 C4:2 B3:2 A3:2 G3:2 |
         A3:8 F#3:4 | G3:8 B3:4 | C4:4 D4:4 D3:4 | G3:8 G2:4 |
         G3:12 | F#3:12 | E3:4 G3:4 E3:4 | A3:8 A2:4 |
         A3:12 | B3:4 D4:4 C#4:4 | D4:4 F#3:4 A3:4 | D4:4 D3:4 C4:4 |
         B3:8 B3:4 | C4:8 C4:4 | B3:4 A3:4 G3:4 | D4:8 r:4 |
         r:8 F#3:4 | E3:4 G3:4 F#3:4 | G3:4 B2:4 D3:4 | G3:4 D3:4 G2:4`,
  },
  {
    id: "song-canon-in-d",
    name: "Canon in D (theme)",
    composer: "Johann Pachelbel (c. 1680)",
    level: "intermediate",
    complete: false,
    covers: "The ground bass with the first two melodic variations. The full canon continues with many more variations over the same bass.",
    tonic: "D",
    mode: "major",
    meter: "4/4",
    beat: 4,
    bpm: 60,
    description: "The eight-note bass line repeats while the melody above it moves from half notes to quarters. Keep the bass steady.",
    rh: `F#5:8 E5:8 | D5:8 C#5:8 | B4:8 A4:8 | B4:8 C#5:8 |
         D5:4 F#5:4 A5:4 G5:4 | F#5:4 D5:4 F#5:4 E5:4 | D5:4 B4:4 D5:4 A4:4 | G4:4 B4:4 A4:4 G4:4 |
         F#4:16`,
    lh: `D3:8 A2:8 | B2:8 F#2:8 | G2:8 D2:8 | G2:8 A2:8 |
         D3:8 A2:8 | B2:8 F#2:8 | G2:8 D2:8 | G2:8 A2:8 | D3:16`,
  },
  {
    id: "song-prelude-in-c",
    name: "Prelude in C",
    composer: "Johann Sebastian Bach (BWV 846, 1722)",
    level: "intermediate",
    complete: true,
    tonic: "C",
    mode: "major",
    meter: "4/4",
    beat: 4,
    bpm: 72,
    description: "All thirty-five bars. One broken chord per bar, played twice: the left hand takes the two lowest notes and the right hand answers.",
    rh: PRELUDE_RH,
    lh: PRELUDE_LH,
  },
  {
    id: "song-gymnopedie-1",
    name: "Gymnopédie No. 1 (opening)",
    composer: "Erik Satie (1888)",
    level: "intermediate",
    complete: false,
    covers: "The introduction and the first phrase of the melody only.",
    tonic: "D",
    mode: "major",
    meter: "3/4",
    beat: 4,
    bpm: 72,
    description: "Slow and spacious. The left hand leaps from a low bass note to a chord in every bar while the melody floats above.",
    rh: `r:12 | r:12 | r:4 F#5:4 A5:4 | G5:4 F#5:4 C#5:4 | B4:4 C#5:4 D5:4 | A4:12 | F#4:12 | F#4:12`,
    lh: `G2:4 B3+D4+F#4:8 | D2:4 A3+C#4+F#4:8 | G2:4 B3+D4+F#4:8 | D2:4 A3+C#4+F#4:8 |
         G2:4 B3+D4+F#4:8 | D2:4 A3+C#4+F#4:8 | G2:4 B3+D4+F#4:8 | D2:4 A3+C#4+F#4:8`,
  },
  {
    id: "song-brahms-lullaby",
    name: "Lullaby (Wiegenlied)",
    composer: "Johannes Brahms (Op. 49 No. 4, 1868)",
    level: "intermediate",
    complete: true,
    tonic: "C",
    mode: "major",
    meter: "3/4",
    beat: 4,
    bpm: 80,
    pickup: 4,
    description: "A rocking broken-chord left hand under a singing melody. Keep the left hand much quieter than the right.",
    rh: `E4:2 E4:2 | G4:6 E4:2 E4:4 | G4:8 E4:2 G4:2 | C5:4 B4:6 A4:2 | A4:4 G4:4 D4:2 E4:2 |
         F4:4 D4:4 D4:2 E4:2 | F4:8 D4:2 F4:2 | B4:2 A4:2 G4:4 B4:4 | C5:8 C4:2 C4:2 |
         C5:8 A4:2 F4:2 | G4:8 E4:2 C4:2 | F4:4 G4:4 A4:4 | G4:8 C4:2 C4:2 |
         C5:8 A4:2 F4:2 | G4:8 E4:2 C4:2 | F4:4 E4:4 D4:4 | C4:8`,
    lh: `r:4 | ${waltz("C C C G G G G C F C G C F C G")} | C3:8`,
  },
  {
    id: "song-silent-night",
    name: "Silent Night",
    composer: "Franz Xaver Gruber (1818)",
    level: "intermediate",
    complete: true,
    tonic: "C",
    mode: "major",
    meter: "6/8",
    beat: 2,
    bpm: 120,
    description: "In a gentle six-eight. The dotted figure that opens almost every bar should lilt, not snap.",
    rh: `G4:3 A4:1 G4:2 E4:6 | G4:3 A4:1 G4:2 E4:6 | D5:4 D5:2 B4:6 | C5:4 C5:2 G4:6 |
         A4:4 A4:2 C5:3 B4:1 A4:2 | G4:3 A4:1 G4:2 E4:6 | A4:4 A4:2 C5:3 B4:1 A4:2 | G4:3 A4:1 G4:2 E4:6 |
         D5:4 D5:2 F5:3 D5:1 B4:2 | C5:6 E5:6 | C5:3 G4:1 E4:2 G4:3 F4:1 D4:2 | C4:12`,
    lh: `${six8("C C G C F C F C G C")} | C3:2 E3:2 G3:2 G2:2 B2:2 D3:2 | C3:12`,
  },
  {
    id: "song-auld-lang-syne",
    name: "Auld Lang Syne",
    composer: "Traditional Scottish (words Robert Burns, 1788)",
    level: "intermediate",
    complete: true,
    tonic: "C",
    mode: "major",
    meter: "4/4",
    beat: 4,
    bpm: 92,
    pickup: 4,
    description: "Verse and chorus. A five-note (pentatonic) tune with a dotted rhythm in every bar and wide leaps in the chorus.",
    rh: `G3:4 | C4:6 C4:2 C4:4 E4:4 | D4:6 C4:2 D4:4 E4:4 | C4:6 C4:2 E4:4 G4:4 | A4:12 A4:4 |
         G4:6 E4:2 E4:4 C4:4 | D4:6 C4:2 D4:4 E4:4 | C4:6 A3:2 A3:4 G3:4 | C4:12 A4:4 |
         G4:6 E4:2 E4:4 C4:4 | D4:6 C4:2 D4:4 A4:4 | G4:6 E4:2 E4:4 G4:4 | A4:12 C5:4 |
         G4:6 E4:2 E4:4 C4:4 | D4:6 C4:2 D4:4 E4:4 | C4:6 A3:2 A3:4 G3:4 | C4:12`,
    lh: `r:4 | C3:8 G3:8 | G2:8 D3:8 | C3:8 G3:8 | F2:8 C3:8 | C3:8 G3:8 | G2:8 D3:8 | F2:8 G2:8 | C3:8 G3:8 |
         C3:8 G3:8 | G2:8 D3:8 | C3:8 G3:8 | F2:8 C3:8 | C3:8 G3:8 | G2:8 D3:8 | F2:8 G2:8 | C3:12`,
  },
  {
    id: "song-amazing-grace",
    name: "Amazing Grace",
    composer: "Traditional American (tune 'New Britain', 1829)",
    level: "intermediate",
    complete: true,
    tonic: "G",
    mode: "major",
    meter: "3/4",
    beat: 4,
    bpm: 84,
    pickup: 4,
    description: "A slow three-time melody over broken chords. The quick pairs of eighth notes should be sung through, not accented.",
    rh: `D4:4 | G4:8 B4:2 G4:2 | B4:8 A4:4 | G4:8 E4:4 | D4:8 D4:4 |
         G4:8 B4:2 G4:2 | B4:8 A4:4 | D5:12 | D5:8 B4:4 |
         D5:6 B4:2 D5:2 B4:2 | G4:8 D4:4 | E4:6 G4:2 G4:2 E4:2 | D4:8 D4:4 |
         G4:8 B4:2 G4:2 | B4:8 A4:4 | G4:12 | G4:8`,
    lh: `r:4 | ${waltz("G G C G G G D D G G C G G D G")} | G2:8`,
  },
  {
    id: "song-jesu-joy",
    name: "Jesu, Joy of Man's Desiring (theme)",
    composer: "Johann Sebastian Bach (BWV 147, 1723)",
    level: "intermediate",
    complete: false,
    covers: "The flowing eight-bar instrumental theme. The chorale verses that alternate with it are not included.",
    tonic: "G",
    mode: "major",
    meter: "9/8",
    beat: 2,
    bpm: 168,
    description: "A stream of even eighth notes in groups of three. The left hand marks each group; let the right hand flow over it.",
    rh: `r:2 G4:2 A4:2 B4:2 D5:2 C5:2 C5:2 E5:2 D5:2 | D5:2 G5:2 F#5:2 G5:2 D5:2 B4:2 G4:2 A4:2 B4:2 |
         C5:2 D5:2 E5:2 D5:2 C5:2 B4:2 A4:2 B4:2 G4:2 | F#4:2 G4:2 A4:2 D4:2 F#4:2 A4:2 C5:2 B4:2 A4:2 |
         B4:2 G4:2 A4:2 B4:2 D5:2 C5:2 C5:2 E5:2 D5:2 | D5:2 G5:2 F#5:2 G5:2 D5:2 B4:2 G4:2 A4:2 B4:2 |
         E4:2 D5:2 C5:2 B4:2 A4:2 G4:2 D4:2 G4:2 F#4:2 | G4:2 B4:2 D5:2 G5:2 D5:2 B4:2 G4:6`,
    lh: `G2:6 B2:6 C3:6 | B2:6 G2:6 E3:6 | C3:6 G2:6 D3:6 | D3:6 D3:6 D3:6 |
         G2:6 B2:6 C3:6 | B2:6 G2:6 E3:6 | C3:6 D3:6 D3:6 | G2:6 G2:6 G2:6`,
  },
];
