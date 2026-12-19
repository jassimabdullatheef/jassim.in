<script>
  import { onDestroy } from "svelte";
  import { pianoSampler } from "./PianoSampler.js";
  import { NOTES } from "./theory.js";
  import Piano from "./Piano.svelte";
  import Fretboard from "./Fretboard.svelte";
  import InstrumentSwitch from "./InstrumentSwitch.svelte";
  import { INSTRUMENTS } from "./fretboard.js";

  export let selectedKey = "C";
  /** @type {any} */
  export let scale = null;
  /** @type {Array<{ name: string, semitones: number, degree: number }>} */
  export let notes = [];
  /** @type {"keyboard" | "guitar" | "ukulele"} */
  export let instrument = "keyboard";

  let samplerLoaded = false;
  let samplerLoading = false;
  /** @type {Set<string>} */
  let pressed = new Set();
  let playing = false;
  /** @type {ReturnType<typeof setTimeout>[]} */
  let timers = [];

  onDestroy(() => stopScale());

  // Every key whose pitch belongs to the scale, labelled with its degree.
  $: degreeNames = scale ? scale.degrees.split(" ") : [];
  $: marks = (() => {
    const m = new Map();
    notes.slice(0, degreeNames.length).forEach((n, i) => {
      const kind =
        i === 0 ? "root" : scale.colorIdx.includes(i) ? "color" : "in";
      for (const octave of [3, 4])
        m.set(n.name + octave, { label: degreeNames[i], kind });
    });
    return m;
  })();
  // The same marks by note name, for the fretboards.
  $: pitchMarks = new Map(
    notes.slice(0, degreeNames.length).map((n, i) => [
      n.name,
      {
        label: degreeNames[i],
        kind: i === 0 ? "root" : scale.colorIdx.includes(i) ? "color" : "in",
      },
    ]),
  );

  function stopScale() {
    timers.forEach(clearTimeout);
    timers = [];
    pressed = new Set();
    playing = false;
  }

  // Play the scale up and back down so its colour can be heard.
  function playScale() {
    if (playing) {
      stopScale();
      pianoSampler.stopAll();
      return;
    }
    if (!samplerLoaded || !notes.length) return;
    const root = NOTES.indexOf(selectedKey);
    const upward = notes.map((n) => ({
      note: n.name,
      octave: 3 + Math.floor((root + n.semitones) / 12),
    }));
    const run = [...upward, ...upward.slice(0, -1).reverse()];
    const stepMs = notes.length > 9 ? 190 : 260;
    playing = true;
    run.forEach((n, i) => {
      timers.push(
        setTimeout(() => {
          pressed = new Set([n.note + n.octave]);
          pianoSampler.playNote(n.note, n.octave, 0.8, (stepMs / 1000) * 1.4);
        }, i * stepMs),
      );
    });
    timers.push(setTimeout(stopScale, run.length * stepMs + 200));
  }

  // Changing key or scale cuts any run in progress.
  $: selectedKey, scale, stopScale();
</script>

<div class="keyboard-panel">
  <div class="panel-head">
    <InstrumentSwitch bind:instrument />
    <button
      type="button"
      class="play"
      on:click={playScale}
      disabled={!samplerLoaded}
    >
      {#if samplerLoading}loading samples…{:else if playing}■ stop{:else}▶
        play scale{/if}
    </button>
  </div>

  {#if instrument === "keyboard"}
    <Piano
      {marks}
      bind:pressed
      bind:ready={samplerLoaded}
      bind:loading={samplerLoading}
    />
  {:else}
    {#key instrument}
      <Fretboard
        {instrument}
        {pitchMarks}
        bind:pressed
        bind:ready={samplerLoaded}
        bind:loading={samplerLoading}
      />
    {/key}
    <div class="tuning">
      tuning {INSTRUMENTS[instrument].tuning} · numbers are scale degrees ·
      click a note to hear it
    </div>
  {/if}

  <div class="legend">
    <span><i class="sw in"></i>in scale</span>
    <span><i class="sw root"></i>root</span>
    {#if scale?.colorIdx.length}
      <span><i class="sw color"></i>colour note</span>
    {/if}
  </div>

  <div class="steps" aria-label="Notes and steps of the scale">
    {#each notes as n, i}
      <div
        class="note"
        class:root={i === 0 || i === notes.length - 1}
        class:color={scale?.colorIdx.includes(i)}
      >
        <span class="note-name">{n.name}</span>
        <span class="note-deg"
          >{i === notes.length - 1 ? "8" : degreeNames[i]}</span
        >
      </div>
      {#if i < notes.length - 1}
        <span class="gap" title={scale.intervals[i]}>{scale.intervals[i]}</span>
      {/if}
    {/each}
  </div>
</div>

<style lang="scss">
  .keyboard-panel {
    min-width: 0;
  }
  .panel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
  }
  .tuning {
    color: var(--dim);
    font-size: 12px;
    margin-top: 4px;
  }
  .play {
    border: 1px solid var(--border);
    background: transparent;
    color: var(--accent);
    padding: 3px 12px;
    border-radius: 4px;
    cursor: pointer;
    font-size: 13px;
    &:hover:not(:disabled) {
      background: var(--border);
      color: var(--accent2);
    }
    &:disabled {
      color: var(--dim);
      cursor: default;
    }
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
    margin-top: 8px;
    color: var(--dim);
    font-size: 12px;
    span {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
  }
  .sw {
    width: 10px;
    height: 10px;
    border-radius: 2px;
    display: inline-block;
    &.in {
      background: var(--fg);
    }
    &.root {
      background: var(--accent);
    }
    &.color {
      background: var(--accent2);
    }
  }

  .steps {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
    margin-top: 14px;
  }
  .note {
    display: flex;
    flex-direction: column;
    align-items: center;
    min-width: 38px;
    padding: 4px 6px;
    border: 1px solid var(--border);
    border-radius: 4px;
    &.color {
      border-color: var(--accent2);
      .note-name {
        color: var(--accent2);
      }
    }
    &.root {
      border-color: var(--accent);
      .note-name {
        color: var(--accent);
      }
    }
  }
  .note-name {
    font-weight: 700;
  }
  .note-deg {
    color: var(--dim);
    font-size: 11px;
  }
  .gap {
    color: var(--dim);
    font-size: 11px;
  }
</style>
