<script>
  // A fretboard drawn the way tab is written: highest string on top, nut on
  // the left. `pitchMarks` lights every position of a note; an optional
  // `voicing` (one fret per string) picks out a single chord shape.
  import { onMount, onDestroy } from "svelte";
  import { pianoSampler } from "./PianoSampler.js";
  import { INSTRUMENTS, noteAt } from "./fretboard.js";

  /** @type {"guitar" | "ukulele"} */
  export let instrument = "guitar";
  /** @type {Map<string, { label?: string, kind?: string }>} */
  export let pitchMarks = new Map();
  /** @type {(number | null)[] | null} */
  export let voicing = null;
  /** Keys currently sounding, as note+octave ids. @type {Set<string>} */
  export let pressed = new Set();
  export let ready = false;
  export let loading = false;

  const FRET_W = 44;
  const OPEN_W = 38;
  const LABEL_W = 22;
  const ROW_H = 26;
  const TOP = 14;

  $: inst = INSTRUMENTS[instrument];
  // Drawn top to bottom: highest string first.
  $: rows = inst.strings.map((s, i) => ({ string: s, index: i })).reverse();
  $: width = LABEL_W + OPEN_W + inst.frets * FRET_W + 8;
  $: height = TOP + rows.length * ROW_H + 22;
  $: fretX = (/** @type {number} */ f) =>
    f === 0
      ? LABEL_W + OPEN_W / 2
      : LABEL_W + OPEN_W + (f - 0.5) * FRET_W;
  $: rowY = (/** @type {number} */ r) => TOP + r * ROW_H + ROW_H / 2;

  // Notes sounding right now, by pitch class, so a played scale or chord
  // lights up wherever it sits on the neck.
  $: soundingPcs = new Set([...pressed].map((id) => id.replace(/\d+$/, "")));

  $: dots = rows.flatMap((row, r) =>
    Array.from({ length: inst.frets + 1 }, (_, f) => {
      const n = noteAt(row.string, f);
      const mark = pitchMarks.get(n.note);
      if (!mark) return null;
      const inShape = voicing ? voicing[row.index] === f : true;
      return { ...n, f, r, mark, inShape, id: n.note + n.octave };
    }).filter(Boolean),
  );

  onMount(async () => {
    if (pianoSampler.isLoaded) {
      ready = true;
      return;
    }
    loading = true;
    if (pianoSampler.isLoading) await pianoSampler.whenLoaded();
    else await pianoSampler.init();
    ready = pianoSampler.isLoaded;
    loading = false;
  });
  onDestroy(() => pianoSampler.stopAll());

  /** @param {{ note: string, octave: number }} n */
  function pluck(n) {
    if (!ready) return;
    pianoSampler.playNote(n.note, n.octave, 0.8, 0.9);
    const id = n.note + n.octave;
    pressed = new Set([id]);
    setTimeout(() => {
      if (pressed.has(id) && pressed.size === 1) pressed = new Set();
    }, 350);
  }
</script>

<div class="fret-scroll">
  <svg
    {width}
    {height}
    viewBox="0 0 {width} {height}"
    class:loading
    role="group"
    aria-label="{inst.name} fretboard, tuning {inst.tuning}"
  >
    <!-- inlays -->
    {#each inst.inlays as f}
      <circle
        class="inlay"
        cx={fretX(f)}
        cy={TOP + (rows.length * ROW_H) / 2}
        r="4"
      />
    {/each}

    <!-- frets and nut -->
    <rect
      class="nut"
      x={LABEL_W + OPEN_W - 2}
      y={TOP + ROW_H / 2}
      width="4"
      height={(rows.length - 1) * ROW_H}
    />
    {#each Array.from({ length: inst.frets }, (_, i) => i + 1) as f}
      <line
        class="fret"
        x1={LABEL_W + OPEN_W + f * FRET_W}
        x2={LABEL_W + OPEN_W + f * FRET_W}
        y1={TOP + ROW_H / 2}
        y2={TOP + ROW_H / 2 + (rows.length - 1) * ROW_H}
      />
      <text class="fret-num" x={fretX(f)} y={height - 5}>{f}</text>
    {/each}

    <!-- strings -->
    {#each rows as row, r}
      <line
        class="string"
        x1={LABEL_W + OPEN_W}
        x2={width - 8}
        y1={rowY(r)}
        y2={rowY(r)}
      />
      <text class="string-name" x={LABEL_W / 2} y={rowY(r) + 4}
        >{row.string.note}</text
      >
      {#if voicing && voicing[row.index] === null}
        <text class="muted" x={fretX(0)} y={rowY(r) + 4}>x</text>
      {/if}
    {/each}

    <!-- notes -->
    {#each dots as d (d.r + "-" + d.f)}
      <g
        class="dot {d.mark.kind ?? 'in'}"
        class:faint={!d.inShape}
        class:sounding={soundingPcs.has(d.note) && d.inShape}
        role="button"
        tabindex="-1"
        aria-label="{d.note}{d.mark.label ? `, ${d.mark.label}` : ''}, fret {d.f}"
        on:mousedown={() => pluck(d)}
        on:touchstart|preventDefault={() => pluck(d)}
      >
        <circle cx={fretX(d.f)} cy={rowY(d.r)} r={d.inShape ? 10 : 7} />
        {#if d.inShape}
          <text x={fretX(d.f)} y={rowY(d.r) + 3.5}>{d.mark.label ?? d.note}</text>
        {/if}
      </g>
    {/each}
  </svg>
</div>

<style lang="scss">
  .fret-scroll {
    overflow-x: auto;
    padding-bottom: 4px;
  }
  svg {
    display: block;
    max-width: none;
    &.loading {
      opacity: 0.5;
    }
  }
  .string {
    stroke: var(--dim);
    stroke-width: 1;
  }
  .fret {
    stroke: var(--border);
    stroke-width: 1.5;
  }
  .nut {
    fill: var(--dim);
  }
  .inlay {
    fill: var(--border);
  }
  text {
    text-anchor: middle;
    font-size: 10px;
    font-family: inherit;
    user-select: none;
  }
  .fret-num,
  .string-name {
    fill: var(--dim);
  }
  .muted {
    fill: var(--accent2);
    font-size: 12px;
    font-weight: 700;
  }
  .dot {
    cursor: pointer;
    outline: none;
    circle {
      fill: var(--fg);
      stroke: var(--bg);
      stroke-width: 1.5;
    }
    text {
      fill: var(--bg);
      font-weight: 700;
      pointer-events: none;
    }
    &.color circle {
      fill: var(--accent2);
    }
    &.root circle {
      fill: var(--accent);
    }
    // Chord tones that are not part of the shape being shown.
    &.faint circle {
      fill: var(--bg2);
      stroke: var(--dim);
      stroke-width: 1;
    }
    &.sounding circle {
      fill: var(--link);
    }
    &:hover circle {
      stroke: var(--accent2);
    }
  }
</style>
