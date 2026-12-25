<script>
  import { onMount } from "svelte";
  import { page } from "$app/stores";
  import { replaceState } from "$app/navigation";
  import Metronome from "./Metronome.svelte";
  import MetronomeDialog from "./MetronomeDialog.svelte";
  import ScaleNavigator from "./ScaleNavigator.svelte";
  import ScaleKeyboard from "./ScaleKeyboard.svelte";
  import ScaleInfo from "./ScaleInfo.svelte";
  import ProgressGrid from "./ProgressGrid.svelte";
  import ChordLibrary from "./ChordLibrary.svelte";
  import DrillNotation from "./DrillNotation.svelte";
  import scalesData from "./scales.json";
  import { scaleNotes, slug, completionKey } from "./theory.js";

  const PROGRESS_KEY = "scale-progress";
  const STATE_KEY = "scale-pro-state";
  const INSTRUMENT_KEY = "scale-pro-instrument";
  const VIEWS = [
    { id: "scale", label: "scale", hint: "keyboard or fretboard, mood and formula" },
    { id: "chords", label: "chords", hint: "chords in this scale, and a chord library" },
    { id: "drill", label: "drill", hint: "exercises with notation and metronome" },
    { id: "progress", label: "progress", hint: "every key and scale at a glance" },
  ];

  const { keys, scales, families, vibes } = scalesData;

  // ── Selection ────────────────────────────────────────────────────────
  // The URL can carry the selection (?key=d&scale=dorian&view=drill) so a
  // particular scale can be linked to; otherwise the last one used is restored.
  const params = $page.url.searchParams;
  const findKey = (/** @type {string | null} */ v) =>
    keys.find((k) => slug(k) === slug(v ?? "")) ?? null;
  const findScale = (/** @type {string | null} */ v) =>
    scales.find((s) => slug(s.name) === slug(v ?? "")) ?? null;
  const findView = (/** @type {string | null} */ v) =>
    VIEWS.find((x) => x.id === v)?.id ?? null;

  let selectedKey = findKey(params.get("key")) ?? "C";
  let selectedScale = findScale(params.get("scale")) ?? scales[0];
  let view = findView(params.get("view")) ?? "scale";
  /** @type {"keyboard" | "guitar" | "ukulele"} */
  let instrument = "keyboard";
  /** @type {{ [key: string]: boolean }} */
  let completionData = {};
  let mounted = false;

  onMount(() => {
    try {
      completionData = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? "{}");
    } catch (e) {
      completionData = {};
    }
    try {
      const saved = localStorage.getItem(INSTRUMENT_KEY);
      if (saved === "guitar" || saved === "ukulele") instrument = saved;
    } catch (e) {}
    // No selection in the URL: pick up where the last session left off.
    if (!params.has("key") && !params.has("scale")) {
      try {
        const saved = JSON.parse(localStorage.getItem(STATE_KEY) ?? "{}");
        selectedKey = findKey(saved.key) ?? selectedKey;
        selectedScale = findScale(saved.scale) ?? selectedScale;
        if (!params.has("view")) view = findView(saved.view) ?? view;
      } catch (e) {}
    }
    mounted = true;
  });

  // The instrument choice is shared by the scale and chords tabs.
  $: if (mounted) {
    try {
      localStorage.setItem(INSTRUMENT_KEY, instrument);
    } catch (e) {}
  }

  function persist() {
    if (!mounted) return;
    try {
      localStorage.setItem(
        STATE_KEY,
        JSON.stringify({ key: selectedKey, scale: selectedScale.name, view }),
      );
    } catch (e) {}
    try {
      const url = new URL($page.url);
      url.searchParams.set("key", slug(selectedKey));
      url.searchParams.set("scale", slug(selectedScale.name));
      url.searchParams.set("view", view);
      replaceState(url, $page.state);
    } catch (e) {}
  }

  /** @param {string} key @param {string} scaleName */
  function select(key, scaleName) {
    selectedKey = key;
    selectedScale = scales.find((s) => s.name === scaleName) ?? selectedScale;
    persist();
  }

  /** @param {string} id */
  function setView(id) {
    view = id;
    persist();
  }

  // ── Mood filter ──────────────────────────────────────────────────────
  /** @type {string | null} */
  let mood = null;
  $: moodScales = mood ? scales.filter((s) => s.vibes.includes(mood)) : scales;

  /** @param {string | null} next */
  function setMood(next) {
    mood = next;
    // Filtering away the current scale moves to the first one that matches.
    const list = next ? scales.filter((s) => s.vibes.includes(next)) : scales;
    if (!list.includes(selectedScale)) select(selectedKey, list[0].name);
  }

  // prev/next walk the scales the filter leaves in view.
  /** @param {number} dir */
  function stepScale(dir) {
    const i = moodScales.indexOf(selectedScale);
    select(
      selectedKey,
      moodScales[(i + dir + moodScales.length) % moodScales.length].name,
    );
  }

  function saveProgress() {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(completionData));
    } catch (e) {}
  }

  function toggleCompletion() {
    const k = completionKey(selectedKey, selectedScale.name);
    completionData = { ...completionData, [k]: !completionData[k] };
    saveProgress();
  }

  function resetProgress() {
    if (!confirm("Clear all completed scales? This cannot be undone.")) return;
    completionData = {};
    saveProgress();
  }

  $: notes = scaleNotes(selectedKey, selectedScale.intervals);
  $: isCompleted =
    completionData[completionKey(selectedKey, selectedScale.name)] === true;
  $: doneCount = Object.values(completionData).filter(Boolean).length;

  // ── Metronome ────────────────────────────────────────────────────────
  let bpm = 120;
  let timeSignature = { numerator: 4, denominator: 4 };
  let soundType = "tick";
  let countdown = { enabled: true, bars: 1 };
  let showDialog = false;
  let speedProgression = {
    enabled: true,
    startBpm: 60,
    finalBpm: 200,
    increment: 10,
    barsPerSpeed: 4,
    // "bars": step up every barsPerSpeed bars. "pass": after each pass of
    // the drill (or of the bars selected in it).
    stepOn: "bars",
    endBehavior: "continue",
  };
  /** @type {import('./Metronome.svelte').default | null} */
  let metronomeComponent = null;
  /** @type {import('./DrillNotation.svelte').default | null} */
  let drillComponent = null;
  // When the speed ramp is set to step "after each pass", the drill tells
  // the metronome when a pass is over instead of it counting bars.
  $: ladderSpec =
    speedProgression.enabled && speedProgression.stepOn === "pass"
      ? {
          start: speedProgression.startBpm,
          final: speedProgression.finalBpm,
          step: speedProgression.increment,
        }
      : null;
  let metronomeIsPlaying = false;
  let metronomeIsCountdown = false;

  /** @param {CustomEvent} event */
  function handleMetronomeStateChange(event) {
    metronomeIsPlaying = event.detail.isPlaying;
    metronomeIsCountdown = event.detail.isCountdown;
  }

  // Choosing a song sets the metronome to that song's time signature and
  // usual tempo. A bar-counting speed ramp is switched off so the tempo
  // holds; a per-pass ramp is kept and re-aimed to finish at the song's
  // tempo. Going back to an exercise restores whatever was set before.
  /** @type {{ bpm: number, timeSignature: typeof timeSignature, speedProgression: typeof speedProgression } | null} */
  let beforeSong = null;

  /** @param {CustomEvent} event */
  function handleDrillChange(event) {
    const drill = event.detail.drill;
    if (metronomeIsPlaying || metronomeIsCountdown) metronomeComponent?.toggle();
    if (drill?.type === "song") {
      if (!beforeSong) beforeSong = { bpm, timeSignature, speedProgression };
      const [numerator, denominator] = drill.meter.split("/").map(Number);
      timeSignature = { numerator, denominator };
      bpm = drill.bpm;
      const perPass =
        beforeSong.speedProgression.enabled &&
        beforeSong.speedProgression.stepOn === "pass";
      const step = Math.max(1, speedProgression.increment);
      const steps = Math.max(1, Math.round((drill.bpm * 0.4) / step));
      speedProgression = perPass
        ? {
            ...speedProgression,
            enabled: true,
            finalBpm: drill.bpm,
            startBpm: Math.max(30, drill.bpm - steps * step),
          }
        : { ...speedProgression, enabled: false };
    } else if (beforeSong) {
      ({ bpm, timeSignature, speedProgression } = beforeSong);
      beforeSong = null;
    }
  }

  /** @param {CustomEvent} event */
  function handleSettingsChange(event) {
    const d = event.detail;
    bpm = d.bpm;
    timeSignature = d.timeSignature;
    soundType = d.soundType;
    countdown = d.countdown || countdown;
    speedProgression = d.speedProgression || speedProgression;
  }
</script>

<div class="scale-pro">
  <ScaleNavigator
    {keys}
    {scales}
    {families}
    {selectedKey}
    selectedScaleName={selectedScale.name}
    {completionData}
    {vibes}
    {mood}
    on:mood={(e) => setMood(e.detail.mood)}
    on:select={(e) => select(e.detail.key, e.detail.scaleName)}
  />

  <header class="current">
    <div class="current-title">
      <h2>
        <span class="key-name">{selectedKey}</span>
        {selectedScale.name}
        {#if selectedScale.alternateNames.length}
          <span class="alt">({selectedScale.alternateNames.join(", ")})</span>
        {/if}
      </h2>
      <div class="tagline">
        {selectedScale.mood.join(" · ")}
      </div>
    </div>
    <div class="current-actions">
      <button
        type="button"
        class="btn"
        class:on={isCompleted}
        aria-pressed={isCompleted}
        on:click={toggleCompletion}
      >
        {isCompleted ? "[x] completed" : "[ ] mark complete"}
      </button>
      <button type="button" class="btn" on:click={() => stepScale(-1)}>
        ← prev
      </button>
      <button type="button" class="btn" on:click={() => stepScale(1)}>
        next →
      </button>
    </div>
  </header>

  <div class="tabs" role="tablist" aria-label="Scale Pro views">
    {#each VIEWS as v}
      <button
        type="button"
        role="tab"
        class="tab"
        class:active={view === v.id}
        aria-selected={view === v.id}
        title={v.hint}
        on:click={() => setView(v.id)}
      >
        {v.label}{#if v.id === "progress"}
          <span class="tab-count">{doneCount}/{keys.length * scales.length}</span
          >{/if}
      </button>
    {/each}
  </div>

  <!-- Views stay mounted so a drill selection or a running metronome
       survives a look at another tab. -->
  <section class="view scale-view" hidden={view !== "scale"}>
    <ScaleKeyboard
      {selectedKey}
      scale={selectedScale}
      {notes}
      bind:instrument
    />
    <ScaleInfo
      {selectedKey}
      scale={selectedScale}
      {mood}
      on:mood={(e) => setMood(e.detail.mood)}
    />
  </section>

  <section class="view" hidden={view !== "chords"}>
    <ChordLibrary
      {selectedKey}
      scale={selectedScale}
      {notes}
      bind:instrument
      visible={view === "chords"}
    />
  </section>

  <section class="view" hidden={view !== "drill"}>
    <DrillNotation
      bind:this={drillComponent}
      {selectedKey}
      {selectedScale}
      {bpm}
      {speedProgression}
      {soundType}
      visible={view === "drill"}
      isPracticing={metronomeIsPlaying}
      isCountdown={metronomeIsCountdown}
      {ladderSpec}
      stepTempo={() => metronomeComponent?.stepSpeed() ?? null}
      on:toggle-practice={() => metronomeComponent?.toggle()}
      on:drill-change={handleDrillChange}
    >
      <Metronome
        slot="metronome"
        bind:this={metronomeComponent}
        {bpm}
        {timeSignature}
        {soundType}
        {countdown}
        {speedProgression}
        showSettingsButton={true}
        onSettingsClick={() => (showDialog = true)}
        interceptSpace={() => drillComponent?.handleSpace() ?? false}
        on:state-change={handleMetronomeStateChange}
        on:beat={(e) => drillComponent?.practiceBeat(e.detail)}
      />
    </DrillNotation>
  </section>

  <section class="view" hidden={view !== "progress"}>
    <ProgressGrid
      {keys}
      {scales}
      {selectedKey}
      selectedScaleName={selectedScale.name}
      {completionData}
      on:select={(e) => {
        select(e.detail.key, e.detail.scaleName);
        setView("scale");
      }}
      on:reset={resetProgress}
    />
  </section>
</div>

{#if showDialog}
  <MetronomeDialog
    {bpm}
    {timeSignature}
    {soundType}
    {countdown}
    {speedProgression}
    on:close={() => (showDialog = false)}
    on:settings-change={handleSettingsChange}
  />
{/if}

<style lang="scss">
  .scale-pro {
    max-width: 1280px;
  }

  .current {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    margin-top: 22px;
  }
  h2 {
    font-size: 24px;
    line-height: 1.25;
    color: var(--fg);
  }
  .key-name {
    color: var(--accent);
  }
  .alt {
    color: var(--dim);
    font-size: 15px;
    font-weight: 400;
  }
  .tagline {
    color: var(--dim);
    font-size: 13px;
    margin-top: 2px;
  }
  .current-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .btn {
    border: 1px solid var(--border);
    background: transparent;
    color: var(--fg);
    padding: 4px 12px;
    border-radius: 4px;
    cursor: pointer;
    font-size: 13px;
    white-space: nowrap;
    &:hover {
      color: var(--accent2);
      background: var(--border);
    }
    &.on {
      color: var(--accent);
      border-color: var(--accent);
    }
    &:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
  }

  .tabs {
    display: flex;
    gap: 2px;
    margin-top: 18px;
    border-bottom: 1px solid var(--border);
  }
  .tab {
    border: 1px solid transparent;
    border-bottom: none;
    background: transparent;
    color: var(--dim);
    padding: 5px 16px;
    border-radius: 4px 4px 0 0;
    cursor: pointer;
    font-size: 13px;
    margin-bottom: -1px;
    &:hover {
      color: var(--accent2);
    }
    &.active {
      color: var(--accent2);
      border-color: var(--border);
      background: var(--bg2);
      font-weight: 700;
    }
    &:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
  }
  .tab-count {
    color: var(--dim);
    font-weight: 400;
    font-size: 11.5px;
    margin-left: 4px;
  }

  .view {
    padding-top: 20px;
    &[hidden] {
      display: none;
    }
  }
  .scale-view:not([hidden]) {
    display: grid;
    grid-template-columns: minmax(0, 580px) minmax(0, 1fr);
    gap: 28px 40px;
    align-items: start;
  }

  @media (max-width: 1100px) {
    .scale-view:not([hidden]) {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
