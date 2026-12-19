<script>
  // A two-octave playable keyboard (C3–B4). What is highlighted is up to the
  // parent: `marks` maps a key id ("C#3") to a label and a kind.
  import { onMount, onDestroy } from "svelte";
  import { pianoSampler } from "./PianoSampler.js";

  /** @type {Map<string, { label?: string, kind?: string }>} */
  export let marks = new Map();
  /** Keys currently sounding, as ids. Parents can set this during playback.
   * @type {Set<string>} */
  export let pressed = new Set();
  /** True once the piano samples are ready. */
  export let ready = false;
  export let loading = false;

  const WHITE = ["C", "D", "E", "F", "G", "A", "B"];
  const BLACK_AFTER = { C: "C#", D: "D#", F: "F#", G: "G#", A: "A#" };
  const WHITE_W = 40;

  const whiteKeys = [3, 4].flatMap((octave, o) =>
    WHITE.map((note, i) => ({ note, octave, x: (o * 7 + i) * WHITE_W })),
  );
  const blackKeys = whiteKeys
    .filter((k) => k.note in BLACK_AFTER)
    .map((k) => ({
      note: BLACK_AFTER[/** @type {keyof typeof BLACK_AFTER} */ (k.note)],
      octave: k.octave,
      x: k.x + WHITE_W - 14,
    }));
  const allKeys = [
    ...whiteKeys.map((k) => ({ ...k, black: false })),
    ...blackKeys.map((k) => ({ ...k, black: true })),
  ];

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

  /** @param {string} note @param {number} octave */
  function down(note, octave) {
    if (!ready) return;
    const id = note + octave;
    if (pressed.has(id)) return;
    pressed = new Set(pressed).add(id);
    pianoSampler.playNote(note, octave, 0.8, 0);
  }

  /** @param {string} note @param {number} octave */
  function up(note, octave) {
    const id = note + octave;
    if (!pressed.has(id)) return;
    const next = new Set(pressed);
    next.delete(id);
    pressed = next;
    pianoSampler.stopNote(note, octave);
  }
</script>

<div class="piano-scroll">
  <div
    class="piano"
    class:loading
    style="width: {whiteKeys.length * WHITE_W}px"
  >
    {#each allKeys as k (k.note + k.octave)}
      {@const mark = marks.get(k.note + k.octave)}
      <button
        type="button"
        class="key {mark?.kind ?? ''}"
        class:white={!k.black}
        class:black={k.black}
        class:in={mark}
        class:pressed={pressed.has(k.note + k.octave)}
        style="left: {k.x}px"
        aria-label="{k.note}{k.octave}{mark?.label ? `, ${mark.label}` : ''}"
        on:mousedown={() => down(k.note, k.octave)}
        on:mouseup={() => up(k.note, k.octave)}
        on:mouseleave={() => up(k.note, k.octave)}
        on:touchstart|preventDefault={() => down(k.note, k.octave)}
        on:touchend|preventDefault={() => up(k.note, k.octave)}
      >
        {#if mark?.label}<span class="deg">{mark.label}</span>{/if}
        {#if !k.black}<span class="name">{k.note}</span>{/if}
      </button>
    {/each}
  </div>
</div>

<style lang="scss">
  .piano-scroll {
    overflow-x: auto;
    padding-bottom: 4px;
  }
  .piano {
    position: relative;
    height: 170px;
    &.loading {
      opacity: 0.5;
      pointer-events: none;
    }
  }
  .key {
    position: absolute;
    top: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    gap: 2px;
    padding: 0 0 6px;
    cursor: pointer;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
    border-radius: 0 0 3px 3px;
    font-size: 10.5px;
    line-height: 1.2;
    transition: transform 0.06s ease;
    &.pressed {
      transform: translateY(2px);
    }
  }
  .white {
    width: 40px;
    height: 100%;
    z-index: 1;
    border: 1px solid var(--bg);
    // Unmarked: a dim key. Marked: fully lit.
    background: color-mix(in srgb, var(--fg) 22%, var(--bg));
    color: color-mix(in srgb, var(--fg) 45%, var(--bg));
    &.in {
      background: var(--fg);
      color: var(--bg);
    }
  }
  .black {
    width: 28px;
    height: 60%;
    z-index: 2;
    border: 1px solid var(--bg);
    background: var(--bg2);
    color: var(--bg);
    &.in {
      background: color-mix(in srgb, var(--fg) 70%, var(--bg));
      box-shadow: inset 0 0 0 1px var(--bg);
    }
  }
  .key.color {
    background: var(--accent2);
  }
  .key.root {
    background: var(--accent);
  }
  .key.pressed {
    background: var(--link);
    color: var(--bg);
  }
  .deg {
    font-weight: 700;
  }
  .name {
    opacity: 0.7;
  }
</style>
