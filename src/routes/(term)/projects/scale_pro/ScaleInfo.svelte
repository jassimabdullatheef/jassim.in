<script>
  import { createEventDispatcher } from "svelte";
  import { parentMajor, ORDINALS } from "./theory.js";

  export let selectedKey = "C";
  /** @type {any} */
  export let scale = null;
  /** Active mood filter, if any. @type {string | null} */
  export let mood = null;

  const dispatch = createEventDispatcher();

  $: parent =
    scale?.modeDegree && scale.modeDegree > 1
      ? parentMajor(selectedKey, scale.modeDegree)
      : null;
</script>

{#if scale}
  <div class="info">
    <div class="panel-title">// mood</div>
    <p class="feel">{scale.feel}</p>

    <div class="tags">
      <span class="tags-label">more scales that feel</span>
      {#each scale.vibes as v}
        <button
          type="button"
          class="tag"
          class:active={mood === v}
          aria-pressed={mood === v}
          on:click={() => dispatch("mood", { mood: mood === v ? null : v })}
          >{v}</button
        >
      {/each}
    </div>

    <dl class="facts">
      <div>
        <dt>formula</dt>
        <dd class="formula">{scale.degrees}</dd>
      </div>
      {#if scale.brightness}
        <div>
          <dt>brightness</dt>
          <dd>
            <span
              class="meter"
              role="img"
              aria-label="{scale.brightness} of 7"
              >{"█".repeat(scale.brightness)}<span class="meter-off"
                >{"█".repeat(7 - scale.brightness)}</span
              ></span
            >
            {scale.brightness} of 7 among the modes
          </dd>
        </div>
      {/if}
      <div>
        <dt>colour note</dt>
        <dd>{scale.color}</dd>
      </div>
      <div>
        <dt>home chord</dt>
        <dd>
          {#if scale.chord === "any"}none — it fits over anything{:else}{selectedKey}{scale.chord}{/if}
        </dd>
      </div>
      {#if parent}
        <div>
          <dt>same notes as</dt>
          <dd>
            {parent} major, starting on its {ORDINALS[scale.modeDegree - 1]} note
          </dd>
        </div>
      {/if}
      <div>
        <dt>used in</dt>
        <dd>{scale.usedIn.join(", ")}</dd>
      </div>
      <div>
        <dt>heard in</dt>
        <dd>{scale.heardIn.join(" · ")}</dd>
      </div>
      <div>
        <dt>practice tip</dt>
        <dd>{scale.tip}</dd>
      </div>
    </dl>
  </div>
{/if}

<style lang="scss">
  .info {
    min-width: 0;
  }
  .panel-title {
    color: var(--dim);
    font-size: 12.5px;
    margin-bottom: 10px;
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin-top: 12px;
  }
  .tags-label {
    color: var(--dim);
    font-size: 12.5px;
    margin-right: 2px;
  }
  .tag {
    border: 1px solid var(--border);
    background: transparent;
    color: var(--accent2);
    padding: 1px 10px;
    border-radius: 4px;
    font-size: 12.5px;
    cursor: pointer;
    &:hover {
      background: var(--border);
    }
    &.active {
      color: var(--bg);
      background: var(--accent);
      border-color: var(--accent);
    }
    &:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
  }
  .feel {
    max-width: 68ch;
    text-wrap: pretty;
  }
  .meter {
    color: var(--accent);
    letter-spacing: 1px;
    margin-right: 8px;
  }
  .meter-off {
    color: var(--border);
  }

  .facts {
    margin: 18px 0 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
    div {
      display: grid;
      grid-template-columns: 112px 1fr;
      gap: 12px;
    }
    dt {
      color: var(--dim);
      font-size: 12.5px;
      padding-top: 1px;
    }
    dd {
      margin: 0;
      max-width: 62ch;
      text-wrap: pretty;
    }
  }
  .formula {
    color: var(--accent2);
    font-weight: 700;
    word-spacing: 0.35em;
  }

  @media (max-width: 720px) {
    .facts div {
      grid-template-columns: 1fr;
      gap: 0;
    }
  }
</style>
