<script>
  import { createEventDispatcher } from "svelte";
  import { completionKey } from "./theory.js";

  /** @type {string[]} */
  export let keys = [];
  /** @type {any[]} */
  export let scales = [];
  export let selectedKey = "C";
  export let selectedScaleName = "Ionian";
  /** @type {{ [key: string]: boolean }} */
  export let completionData = {};

  const dispatch = createEventDispatcher();

  $: total = keys.length * scales.length;
  $: done = scales.reduce(
    (n, s) =>
      n + keys.filter((k) => completionData[completionKey(k, s.name)]).length,
    0,
  );
  $: pct = total ? Math.round((done / total) * 100) : 0;
</script>

<div class="progress">
  <div class="summary">
    <span class="panel-title">// progress</span>
    <span class="bar" aria-hidden="true"
      ><span class="fill" style="width: {pct}%"></span></span
    >
    <span class="count">{done} / {total} · {pct}%</span>
  </div>
  <p class="hint">
    Click a cell to open that scale. Completed scales are filled in.
  </p>

  <div class="grid-scroll">
    <table>
      <thead>
        <tr>
          <th scope="col" class="corner">scale \ key</th>
          {#each keys as k}
            <th scope="col" class:current={k === selectedKey}>{k}</th>
          {/each}
          <th scope="col" class="total">done</th>
        </tr>
      </thead>
      <tbody>
        {#each scales as s}
          {@const rowDone = keys.filter(
            (k) => completionData[completionKey(k, s.name)],
          ).length}
          <tr>
            <th scope="row" class:current={s.name === selectedScaleName}
              >{s.name}</th
            >
            {#each keys as k}
              {@const isDone = completionData[completionKey(k, s.name)]}
              <td>
                <button
                  type="button"
                  class="cell"
                  class:done={isDone}
                  class:current={k === selectedKey &&
                    s.name === selectedScaleName}
                  aria-label="{k} {s.name}{isDone ? ', completed' : ''}"
                  title="{k} {s.name}"
                  on:click={() =>
                    dispatch("select", { key: k, scaleName: s.name })}
                  >{isDone ? "■" : "·"}</button
                >
              </td>
            {/each}
            <td class="total">{rowDone}/{keys.length}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  {#if done > 0}
    <button type="button" class="reset" on:click={() => dispatch("reset")}>
      reset progress
    </button>
  {/if}
</div>

<style lang="scss">
  .summary {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }
  .panel-title {
    color: var(--dim);
    font-size: 12.5px;
  }
  .bar {
    flex: 1;
    min-width: 120px;
    max-width: 320px;
    height: 6px;
    background: var(--border);
    border-radius: 3px;
    overflow: hidden;
  }
  .fill {
    display: block;
    height: 100%;
    background: var(--accent);
  }
  .count {
    font-size: 12.5px;
  }
  .hint {
    color: var(--dim);
    font-size: 12.5px;
    margin: 6px 0 12px;
  }
  .grid-scroll {
    overflow-x: auto;
  }
  table {
    border-collapse: collapse;
    font-size: 12.5px;
  }
  th {
    font-weight: 400;
    color: var(--dim);
    padding: 2px 4px;
    white-space: nowrap;
    &[scope="row"] {
      text-align: left;
      padding-right: 14px;
    }
    &.current {
      color: var(--accent2);
      font-weight: 700;
    }
  }
  .corner {
    text-align: left;
  }
  td {
    padding: 1px;
    text-align: center;
  }
  .total {
    color: var(--dim);
    padding-left: 12px;
    white-space: nowrap;
  }
  .cell {
    width: 30px;
    height: 26px;
    border: 1px solid transparent;
    border-radius: 3px;
    background: transparent;
    color: var(--dim);
    cursor: pointer;
    font-size: 13px;
    line-height: 1;
    &:hover {
      background: var(--border);
      color: var(--accent2);
    }
    &.done {
      color: var(--accent);
    }
    &.current {
      border-color: var(--accent2);
    }
    &:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 1px;
    }
  }
  .reset {
    margin-top: 14px;
    border: 1px solid var(--border);
    background: transparent;
    color: var(--dim);
    padding: 3px 12px;
    border-radius: 4px;
    cursor: pointer;
    font-size: 12.5px;
    &:hover {
      color: var(--accent2);
      background: var(--border);
    }
  }
</style>
