<script>
  import { INSTRUMENTS, INSTRUMENT_IDS } from "./fretboard.js";

  /** @type {"keyboard" | "guitar" | "ukulele"} */
  export let instrument = "keyboard";
</script>

<div class="switch" role="group" aria-label="Instrument">
  {#each INSTRUMENT_IDS as id}
    <button
      type="button"
      class:active={instrument === id}
      aria-pressed={instrument === id}
      on:click={() => (instrument = /** @type {any} */ (id))}
    >
      {INSTRUMENTS[/** @type {keyof typeof INSTRUMENTS} */ (id)].name}
    </button>
  {/each}
</div>

<style lang="scss">
  .switch {
    display: inline-flex;
    border: 1px solid var(--border);
    border-radius: 4px;
    overflow: hidden;
  }
  button {
    border: none;
    border-right: 1px solid var(--border);
    background: transparent;
    color: var(--dim);
    padding: 3px 11px;
    cursor: pointer;
    font-size: 12.5px;
    &:last-child {
      border-right: none;
    }
    &:hover {
      color: var(--accent2);
      background: var(--border);
    }
    &.active {
      color: var(--bg);
      background: var(--accent);
      font-weight: 700;
    }
    &:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: -2px;
    }
  }
</style>
