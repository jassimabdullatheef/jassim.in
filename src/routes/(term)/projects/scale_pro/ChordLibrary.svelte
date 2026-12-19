<script>
  import { onDestroy, tick } from "svelte";
  import { pianoSampler } from "./PianoSampler.js";
  import { NOTES } from "./theory.js";
  import {
    CHORD_TYPES,
    chordType,
    chordName,
    chordNotes,
    chordsInScale,
    fitsScale,
  } from "./chords.js";
  import Piano from "./Piano.svelte";
  import Fretboard from "./Fretboard.svelte";
  import InstrumentSwitch from "./InstrumentSwitch.svelte";
  import { INSTRUMENTS, findVoicing, noteAt } from "./fretboard.js";

  export let selectedKey = "C";
  /** @type {any} */
  export let scale = null;
  /** @type {Array<{ name: string, semitones: number, degree: number }>} */
  export let notes = [];
  /** @type {"keyboard" | "guitar" | "ukulele"} */
  export let instrument = "keyboard";
  /** True while the chords tab is on screen. */
  export let visible = true;

  let ready = false;
  let loading = false;
  /** @type {Set<string>} */
  let pressed = new Set();
  /** @type {ReturnType<typeof setTimeout>[]} */
  let timers = [];

  $: degrees = scale ? scale.degrees.split(" ") : [];
  $: rows = chordsInScale(notes, degrees);
  $: scaleSet = new Set(notes.map((n) => n.name));

  // The chord on show. It resets to the scale's home chord whenever the key
  // or scale changes.
  let root = selectedKey;
  let typeId = "maj";
  $: resetTo(selectedKey, scale);

  /** @param {string} key @param {any} _scale */
  function resetTo(key, _scale) {
    stop();
    const first = chordsInScale(notes, degrees)[0];
    root = key;
    typeId = (first?.triad ?? first?.seventh ?? CHORD_TYPES[0]).id;
  }

  $: type = chordType(typeId);
  $: tones = chordNotes(root, type);
  $: marks = new Map(
    tones.map((t, i) => [
      t.note + t.octave,
      { label: t.degree, kind: i === 0 ? "root" : "in" },
    ]),
  );
  // On a fretted instrument: every position of each chord tone, plus one
  // playable shape and the notes that shape actually sounds.
  $: pitchMarks = new Map(
    tones.map((t, i) => [t.note, { label: t.degree, kind: i === 0 ? "root" : "in" }]),
  );
  $: voicing =
    instrument === "keyboard" ? null : findVoicing(instrument, root, type.semitones);
  $: shapeNotes =
    voicing && instrument !== "keyboard"
      ? voicing
          .map((f, i) =>
            f === null ? null : noteAt(INSTRUMENTS[instrument].strings[i], f),
          )
          .filter(Boolean)
      : null;
  $: shapeText = voicing
    ? voicing.map((f) => (f === null ? "x" : f)).join(voicing.some((f) => (f ?? 0) > 9) ? "-" : " ")
    : "";
  $: inScale = fitsScale(root, type, scaleSet);
  $: scaleRow = rows.find((r) => r.root === root);

  function stop() {
    timers.forEach(clearTimeout);
    timers = [];
    pressed = new Set();
  }

  /** @param {string} r @param {string} id */
  async function show(r, id) {
    root = r;
    typeId = id;
    // Wait for the new chord's notes and shape before sounding it.
    await tick();
    play(false);
  }

  /** @param {boolean} arpeggio */
  function play(arpeggio) {
    if (!ready) return;
    stop();
    pianoSampler.stopAll();
    // On guitar or ukulele, sound the shape that is drawn, string by string.
    if (shapeNotes) {
      const gap = arpeggio ? 240 : 35;
      const lit = new Set();
      shapeNotes.forEach((t, i) =>
        timers.push(
          setTimeout(() => {
            lit.add(t.note + t.octave);
            pressed = arpeggio ? new Set([t.note + t.octave]) : new Set(lit);
            pianoSampler.playNote(t.note, t.octave, 0.75, arpeggio ? 0.6 : 1.6);
          }, i * gap),
        ),
      );
      timers.push(setTimeout(stop, shapeNotes.length * gap + (arpeggio ? 300 : 900)));
      return;
    }
    const which = tones;
    if (arpeggio) {
      const run = [...which, { ...which[0], octave: which[0].octave + 1 }];
      run.forEach((t, i) =>
        timers.push(
          setTimeout(() => {
            pressed = new Set([t.note + t.octave]);
            pianoSampler.playNote(t.note, t.octave, 0.8, 0.5);
          }, i * 280),
        ),
      );
      timers.push(setTimeout(stop, run.length * 280 + 250));
    } else {
      pressed = new Set(which.map((t) => t.note + t.octave));
      pianoSampler.playChord(which, 0.7, 1.4);
      timers.push(setTimeout(stop, 900));
    }
  }

  $: if (!visible) stop();
  onDestroy(stop);
</script>

<div class="chords">
  <div class="detail">
    <!-- Same layout as the scale tab: instrument switch and play buttons on
         one line, the instrument directly under it. -->
    <div class="instrument-row">
      <InstrumentSwitch bind:instrument />
      <div class="detail-actions">
        <button
          type="button"
          class="btn"
          disabled={!ready}
          on:click={() => play(false)}
        >
          {loading ? "loading samples…" : "▶ chord"}
        </button>
        <button
          type="button"
          class="btn"
          disabled={!ready}
          on:click={() => play(true)}>▶ arpeggio</button
        >
      </div>
    </div>

    {#if instrument === "keyboard"}
      <Piano {marks} bind:pressed bind:ready bind:loading />
    {:else}
      {#key instrument}
        <Fretboard
          {instrument}
          {pitchMarks}
          {voicing}
          bind:pressed
          bind:ready
          bind:loading
        />
      {/key}
      <div class="tuning">
        tuning {INSTRUMENTS[instrument].tuning}, low string first in the shape
        · x = muted · hollow dots are the same notes elsewhere on the neck
      </div>
    {/if}

    <div class="detail-head">
      <div>
        <h3>{chordName(root, type)}</h3>
        <div class="detail-sub">
          <span>{type.name}</span>
          {#if scaleRow && inScale}
            <span>· {scaleRow.numeral} of {selectedKey} {scale.name}</span>
          {:else if !inScale}
            <span class="outside">· outside {selectedKey} {scale.name}</span>
          {/if}
        </div>
      </div>
      {#if instrument !== "keyboard"}
        <span class="shape">
          {#if voicing}shape <b>{shapeText}</b>{:else}no comfortable shape
            found — all chord tones shown{/if}
        </span>
      {/if}
    </div>

    <dl class="facts">
      <div>
        <dt>notes</dt>
        <dd class="strong">{tones.map((t) => t.note).join("  ")}</dd>
      </div>
      <div hidden={!shapeNotes}>
        <dt>as played</dt>
        <dd>{(shapeNotes ?? []).map((t) => t.note).join(" ")}</dd>
      </div>
      <div>
        <dt>formula</dt>
        <dd class="strong">{type.formula}</dd>
      </div>
      <div>
        <dt>sound</dt>
        <dd>{type.sound}</dd>
      </div>
    </dl>

    <div class="library">
      <div class="panel-title">// chord library</div>
      <div class="lib-row">
        <span class="lib-label">root</span>
        <div class="chips">
          {#each NOTES as n}
            <button
              type="button"
              class="chord small"
              class:active={n === root}
              class:dimmed={!scaleSet.has(n)}
              aria-pressed={n === root}
              title={scaleSet.has(n)
                ? `${n} is in ${selectedKey} ${scale.name}`
                : `${n} is outside ${selectedKey} ${scale.name}`}
              on:click={() => show(n, typeId)}>{n}</button
            >
          {/each}
        </div>
      </div>
      <div class="lib-row">
        <span class="lib-label">type</span>
        <div class="chips">
          {#each CHORD_TYPES as t}
            <button
              type="button"
              class="chord small"
              class:active={t.id === typeId}
              class:dimmed={!fitsScale(root, t, scaleSet)}
              aria-pressed={t.id === typeId}
              title="{t.name} — {t.sound}"
              on:click={() => show(root, t.id)}
              >{chordName(root, t)}</button
            >
          {/each}
        </div>
      </div>
      <p class="hint">
        Any root with any chord type. Dimmed ones use a note outside the
        current scale.
      </p>
    </div>
  </div>

  <div class="in-scale">
    <div class="panel-title">
      // chords in {selectedKey}
      {scale.name}
    </div>
    <p class="hint">
      Chords built on each note of the scale, using only notes from the scale.
      Click one to see and hear it.
    </p>
    <div class="rows">
      {#each rows as r}
        <div class="row" class:current={r.root === root}>
          <span class="numeral">{r.numeral}</span>
          <div class="row-chords">
            {#each [r.triad, r.seventh].filter(Boolean) as t}
              <button
                type="button"
                class="chord"
                class:active={r.root === root && t.id === typeId}
                aria-pressed={r.root === root && t.id === typeId}
                title="{t.name} — {t.sound}"
                on:click={() => show(r.root, t.id)}
              >
                {chordName(r.root, t)}
              </button>
            {/each}
            {#each r.extras as t}
              <button
                type="button"
                class="chord extra"
                class:active={r.root === root && t.id === typeId}
                aria-pressed={r.root === root && t.id === typeId}
                title="{t.name} — {t.sound}"
                on:click={() => show(r.root, t.id)}
              >
                {chordName(r.root, t)}
              </button>
            {/each}
            {#if !r.triad && !r.seventh && !r.extras.length}
              <span class="none">no standard chord on this note</span>
            {/if}
          </div>
        </div>
      {/each}
    </div>
  </div>
</div>

<style lang="scss">
  .chords {
    display: grid;
    grid-template-columns: minmax(0, 580px) minmax(0, 1fr);
    gap: 28px 40px;
    align-items: start;
  }
  .panel-title {
    color: var(--dim);
    font-size: 12.5px;
  }
  .hint {
    color: var(--dim);
    font-size: 12.5px;
    margin: 6px 0 12px;
    max-width: 62ch;
  }
  .rows {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .row {
    display: grid;
    grid-template-columns: 52px 1fr;
    gap: 10px;
    align-items: start;
    padding: 4px 8px;
    border-left: 2px solid transparent;
    border-radius: 4px;
    &.current {
      border-left-color: var(--accent);
      background: var(--bg2);
    }
  }
  .numeral {
    color: var(--accent2);
    font-weight: 700;
    padding-top: 4px;
  }
  .row-chords,
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .none {
    color: var(--dim);
    font-size: 12.5px;
    padding-top: 4px;
  }
  .chord {
    border: 1px solid var(--border);
    background: transparent;
    color: var(--fg);
    padding: 3px 11px;
    border-radius: 4px;
    cursor: pointer;
    font-size: 13px;
    white-space: nowrap;
    min-width: 62px;
    text-align: left;
    &.extra {
      color: var(--dim);
      min-width: 0;
      font-size: 12px;
    }
    &.small {
      min-width: 0;
      font-size: 12.5px;
      padding: 2px 9px;
    }
    &.dimmed {
      color: var(--dim);
      border-style: dashed;
    }
    &:hover {
      color: var(--accent2);
      background: var(--border);
    }
    &.active {
      color: var(--bg);
      background: var(--accent);
      border-color: var(--accent);
      border-style: solid;
      font-weight: 700;
    }
    &:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
  }

  .detail {
    min-width: 0;
  }
  .detail-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 14px;
  }
  h3 {
    font-size: 22px;
    line-height: 1.2;
    color: var(--accent);
  }
  .detail-sub {
    color: var(--dim);
    font-size: 12.5px;
  }
  .outside {
    color: var(--accent2);
  }
  .detail-actions {
    display: flex;
    gap: 6px;
  }
  .btn {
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
  .instrument-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 10px;
  }
  .shape {
    color: var(--dim);
    font-size: 12.5px;
    b {
      color: var(--accent2);
      letter-spacing: 0.08em;
    }
  }
  .tuning {
    color: var(--dim);
    font-size: 12px;
    margin-top: 4px;
    max-width: 62ch;
  }
  .facts {
    margin: 12px 0 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    div {
      display: grid;
      grid-template-columns: 80px 1fr;
      gap: 12px;
      &[hidden] {
        display: none;
      }
    }
    dt {
      color: var(--dim);
      font-size: 12.5px;
    }
    dd {
      margin: 0;
    }
  }
  .strong {
    color: var(--accent2);
    font-weight: 700;
    white-space: pre;
    word-spacing: 0.3em;
  }
  .library {
    margin-top: 22px;
    padding-top: 14px;
    border-top: 1px dashed var(--border);
  }
  .lib-row {
    display: grid;
    grid-template-columns: 44px 1fr;
    gap: 10px;
    margin-top: 8px;
  }
  .lib-label {
    color: var(--dim);
    font-size: 12.5px;
    padding-top: 3px;
  }

  @media (max-width: 1100px) {
    .chords {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
