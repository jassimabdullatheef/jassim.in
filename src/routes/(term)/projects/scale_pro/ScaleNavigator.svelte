<script>
  import { createEventDispatcher } from "svelte";
  import { completionKey } from "./theory.js";

  /** @type {string[]} */
  export let keys = [];
  /** @type {any[]} */
  export let scales = [];
  /** @type {Array<{ id: string, name: string, description: string }>} */
  export let families = [];
  export let selectedKey = "C";
  export let selectedScaleName = "Ionian";
  /** @type {{ [key: string]: boolean }} */
  export let completionData = {};
  /** Mood categories that can be filtered on. @type {string[]} */
  export let vibes = [];
  /** Active mood filter, or null for all scales. @type {string | null} */
  export let mood = null;

  const dispatch = createEventDispatcher();

  /** @param {string} key @param {string} scaleName */
  function select(key, scaleName) {
    dispatch("select", { key, scaleName });
  }

  /** @param {number} dir */
  function stepKey(dir) {
    const i = keys.indexOf(selectedKey);
    select(keys[(i + dir + keys.length) % keys.length], selectedScaleName);
  }

  /** @param {number} dir */
  function stepScale(dir) {
    const list = shown.length ? shown : scales;
    const i = list.findIndex((s) => s.name === selectedScaleName);
    select(selectedKey, list[(i + dir + list.length) % list.length].name);
  }

  // Scales matching the mood filter; families left empty by it are dropped.
  $: shown = mood ? scales.filter((s) => s.vibes.includes(mood)) : scales;
  $: grouped = families
    .map((f) => ({ ...f, scales: shown.filter((s) => s.family === f.id) }))
    .filter((f) => f.scales.length);
  $: vibeCount = Object.fromEntries(
    vibes.map((v) => [v, scales.filter((s) => s.vibes.includes(v)).length]),
  );

  // How many scales are done in each key, for the marker under each key.
  $: keyDone = Object.fromEntries(
    keys.map((k) => [
      k,
      scales.filter((s) => completionData[completionKey(k, s.name)]).length,
    ]),
  );
</script>

<nav class="navigator" aria-label="Choose key and scale">
  <div class="row">
    <div class="row-label">key</div>
    <div class="row-body">
      <div class="chips">
        {#each keys as k}
          <button
            type="button"
            class="chip key-chip"
            class:active={k === selectedKey}
            aria-pressed={k === selectedKey}
            title="{k}: {keyDone[k]} of {scales.length} scales completed"
            on:click={() => select(k, selectedScaleName)}
          >
            {k}
            <span
              class="key-meter"
              style="--done: {(keyDone[k] / scales.length) * 100}%"
            ></span>
          </button>
        {/each}
      </div>
      <div class="steppers">
        <button
          type="button"
          class="step"
          on:click={() => stepKey(-1)}
          aria-label="Previous key">◂</button
        >
        <button
          type="button"
          class="step"
          on:click={() => stepKey(1)}
          aria-label="Next key">▸</button
        >
      </div>
    </div>
  </div>

  <div class="row">
    <div class="row-label">mood</div>
    <div class="row-body">
      <div class="chips">
        <button
          type="button"
          class="chip mood-chip"
          class:active={!mood}
          aria-pressed={!mood}
          on:click={() => dispatch("mood", { mood: null })}>all</button
        >
        {#each vibes as v}
          <button
            type="button"
            class="chip mood-chip"
            class:active={mood === v}
            aria-pressed={mood === v}
            title="{vibeCount[v]} scales feel {v}"
            on:click={() => dispatch("mood", { mood: mood === v ? null : v })}
            >{v}<span class="mood-count">{vibeCount[v]}</span></button
          >
        {/each}
      </div>
    </div>
  </div>

  <div class="row">
    <div class="row-label">
      scale{#if mood}<span class="filter-note"
          >{shown.length} of {scales.length}</span
        >{/if}
    </div>
    <div class="row-body">
      <div class="families">
        {#each grouped as family}
          <div class="family">
            <div class="family-name" title={family.description}>
              {family.name}
            </div>
            <div class="chips">
              {#each family.scales as s}
                {@const done = completionData[
                  completionKey(selectedKey, s.name)
                ]}
                <button
                  type="button"
                  class="chip"
                  class:active={s.name === selectedScaleName}
                  class:done
                  aria-pressed={s.name === selectedScaleName}
                  title={s.mood.join(", ")}
                  on:click={() => select(selectedKey, s.name)}
                >
                  {s.name}{#if done}<span class="tick" aria-label="completed">
                      ✓</span
                    >{/if}
                </button>
              {/each}
            </div>
          </div>
        {/each}
      </div>
      <div class="steppers">
        <button
          type="button"
          class="step"
          on:click={() => stepScale(-1)}
          aria-label="Previous scale">◂</button
        >
        <button
          type="button"
          class="step"
          on:click={() => stepScale(1)}
          aria-label="Next scale">▸</button
        >
      </div>
    </div>
  </div>
</nav>

<style lang="scss">
  .navigator {
    border: 1px solid var(--border);
    border-radius: 4px;
    background: var(--bg2);
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .row {
    display: grid;
    grid-template-columns: 56px 1fr;
    gap: 10px;
    align-items: start;
  }
  .row-label {
    color: var(--dim);
    font-size: 12.5px;
    padding-top: 5px;
  }
  .row-body {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    justify-content: space-between;
    min-width: 0;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .families {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }
  .family {
    display: grid;
    grid-template-columns: 92px 1fr;
    gap: 8px;
    align-items: start;
  }
  .family-name {
    color: var(--dim);
    font-size: 12px;
    padding-top: 5px;
  }
  .chip {
    position: relative;
    border: 1px solid var(--border);
    background: transparent;
    color: var(--fg);
    padding: 3px 11px;
    border-radius: 4px;
    cursor: pointer;
    font-size: 13px;
    line-height: 1.6;
    white-space: nowrap;
    &:hover {
      color: var(--accent2);
      background: var(--border);
    }
    &.done {
      color: var(--accent);
    }
    &.active {
      color: var(--bg);
      background: var(--accent);
      border-color: var(--accent);
      font-weight: 700;
    }
    &:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
  }
  .tick {
    margin-left: 2px;
  }
  .mood-chip {
    font-size: 12.5px;
    color: var(--dim);
    padding: 2px 10px;
  }
  .mood-count {
    margin-left: 6px;
    font-size: 11px;
    opacity: 0.7;
  }
  .filter-note {
    display: block;
    font-size: 11px;
    color: var(--accent2);
  }
  .key-chip {
    min-width: 42px;
    text-align: center;
    padding-bottom: 6px;
  }
  // Thin bar under each key: how much of that key is done.
  .key-meter {
    position: absolute;
    left: 5px;
    right: 5px;
    bottom: 3px;
    height: 2px;
    background: linear-gradient(
      90deg,
      currentColor var(--done),
      color-mix(in srgb, currentColor 18%, transparent) var(--done)
    );
  }
  .steppers {
    display: flex;
    gap: 4px;
    flex-shrink: 0;
  }
  .step {
    border: 1px solid var(--border);
    background: transparent;
    color: var(--dim);
    width: 30px;
    height: 30px;
    border-radius: 4px;
    cursor: pointer;
    &:hover {
      color: var(--accent2);
      background: var(--border);
    }
    &:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
  }

  @media (max-width: 720px) {
    .row {
      grid-template-columns: 1fr;
      gap: 4px;
    }
    .row-label {
      padding-top: 0;
    }
    .family {
      grid-template-columns: 1fr;
      gap: 2px;
    }
    .family-name {
      padding-top: 0;
    }
  }
</style>
