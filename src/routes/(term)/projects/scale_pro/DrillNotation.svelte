<script>
  import { onMount, onDestroy, createEventDispatcher } from "svelte";
  import {
    getDrillsByCategory,
    drillToAbc,
    formatNoteNames,
    getDrillPattern,
    getHandEvents,
    getBars,
    stepsFromEvents,
    getFingering,
    supportsRhythm,
    songShift,
    categories,
    RHYTHMS,
    NOTE_NAMES,
  } from "./drills";
  import { pianoSampler } from "./PianoSampler.js";

  const dispatch = createEventDispatcher();

  /** @type {string | null} */
  export let selectedKey = null;
  /** @type {{ name: string; alternateNames: string[]; intervals: string[]; description: string } | null} */
  export let selectedScale = null;
  export let bpm = 120;
  export let speedProgression = {
    enabled: true,
    startBpm: 60,
    finalBpm: 200,
    increment: 10,
    barsPerSpeed: 4,
    stepOn: "bars",
    endBehavior: "continue",
  };
  export let soundType = "tick";

  // True while the drill tab is the one on screen.
  export let visible = true;

  // Props for metronome integration
  export let isPracticing = false;
  export let isCountdown = false;

  // Set when the metronome's speed ramp steps "after each pass": start
  // slow, go up a step each time round. The settings live with the
  // metronome; this component says when a pass is done.
  /** @type {{ start: number, final: number, step: number } | null} */
  export let ladderSpec = null;
  /** Ask the metronome to move up a step; returns the new tempo.
   * @type {() => number | null} */
  export let stepTempo = () => null;
  $: ladder = !!ladderSpec;

  /** @type {AudioContext | null} */
  let audioContext = null;

  // Calculate the playback BPM: use startBpm if progressive, otherwise fixed bpm
  $: playbackBpm = speedProgression.enabled ? speedProgression.startBpm : bpm;

  let selectedCategory = "basic-exercises";

  /** @type {any[]} */
  $: drills = getDrillsByCategory(selectedCategory);

  /** @type {any} */
  let selectedDrill = getDrillsByCategory("basic-exercises")[0] || null;

  // Reset selected drill when category changes and notify parent
  $: if (selectedCategory && drills.length > 0) {
    const drillStillExists = drills.some((d) => d.id === selectedDrill?.id);
    if (!drillStillExists) {
      selectedDrill = drills[0];
    }
  }
  $: categoryInfo = categories.find((c) => c.id === selectedCategory);
  $: isSong = selectedDrill?.type === "song";
  // Songs are grouped by level in the drill menu.
  $: drillGroups = drills.some((d) => d.level)
    ? ["beginner", "intermediate"].map((level) => ({
        level,
        drills: drills.filter((d) => d.level === level),
      }))
    : null;
  $: songTranspose =
    isSong && selectedKey ? songShift(selectedDrill, selectedKey) : 0;
  // Which note value the song's tempo counts.
  $: songBeatName = isSong
    ? /** @type {Record<number, string>} */ ({
        2: "eighth note",
        4: "quarter note",
        6: "dotted quarter",
      })[selectedDrill.beat] ?? "beat"
    : "";

  // Tell the page when the drill changes, so the metronome can follow a
  // song's own tempo and time signature.
  let announcedDrill = "";
  $: if (selectedDrill && selectedDrill.id !== announcedDrill) {
    announcedDrill = selectedDrill.id;
    dispatch("drill-change", { drill: selectedDrill });
  }
  /** @type {HTMLDivElement} */
  let notationContainer;
  /** @type {any} */
  let abcjs = null;
  // Drills are always shown and played in full.
  const showFullExercise = true;
  const barsToShow = 4;

  const EPS = 1e-6;

  // ── Practice options ─────────────────────────────────────────────────
  // Which hand(s) Listen plays and the cursor follows, in Practice too.
  /** @type {"left" | "both" | "right"} */
  let hands = "both";
  const handOptions = /** @type {const} */ ([
    { id: "left", label: "Left hand only" },
    { id: "both", label: "Both hands" },
    { id: "right", label: "Right hand only" },
  ]);
  try {
    const saved = localStorage.getItem("scale-pro-hands");
    if (saved === "left" || saved === "right") hands = saved;
  } catch {}
  /** @param {"left" | "both" | "right"} value */
  function setHands(value) {
    hands = value;
    try {
      localStorage.setItem("scale-pro-hands", value);
    } catch {}
  }

  // Hand outline from Lucide (ISC licence).
  const handPaths = [
    "M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2",
    "M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2",
    "M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8",
    "M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15",
  ];

  // Listen repeats the chosen bars until stopped. (Practice always does.)
  let loopOn = false;
  // Chaining: start with one bar and add the next after every pass.
  /** @type {"off" | "forward" | "backward"} */
  let build = "off";
  // While practising one hand, the app plays the other.
  let accompany = false;
  // Practice with the metronome: the app plays your part too, softly, as a
  // guide to play along with.
  let playAlong = false;
  // Listen with the metronome clicking. Kept apart for exercises (on by
  // default) and songs (off by default), since songs usually sound better
  // without it.
  let clickExercises = true;
  let clickSongs = false;
  try {
    playAlong = localStorage.getItem("scale-pro-play-along") === "1";
    const ce = localStorage.getItem("scale-pro-listen-click");
    const cs = localStorage.getItem("scale-pro-listen-click-songs");
    if (ce !== null) clickExercises = ce === "1";
    if (cs !== null) clickSongs = cs === "1";
  } catch {}
  $: listenClick = isSong ? clickSongs : clickExercises;
  /** @param {boolean} on */
  function setListenClick(on) {
    if (isSong) clickSongs = on;
    else clickExercises = on;
    try {
      localStorage.setItem(
        isSong ? "scale-pro-listen-click-songs" : "scale-pro-listen-click",
        on ? "1" : "0",
      );
    } catch {}
  }
  /** @param {boolean} on */
  function setPlayAlong(on) {
    playAlong = on;
    try {
      localStorage.setItem("scale-pro-play-along", on ? "1" : "0");
    } catch {}
  }
  // Dotted rhythms, for eighth-note exercises.
  let rhythm = "straight";
  let showNames = true;
  let showFingers = false;
  // "tempo": follow the metronome. "wait": the cursor waits for your notes.
  /** @type {"tempo" | "wait"} */
  let inputMode = "tempo";
  // Sound notes arriving from the MIDI keyboard through the piano sampler.
  let monitor = true;

  $: rhythmOk = supportsRhythm(selectedDrill);
  $: effRhythm = rhythmOk ? rhythm : "straight";
  $: fingeringOk = !!getFingering(selectedDrill);

  // ── The piece, as timed events ───────────────────────────────────────
  $: score =
    selectedDrill && selectedKey && selectedScale
      ? getHandEvents(selectedDrill, selectedKey, selectedScale.intervals, {
          octave: 4,
          rhythm: effRhythm,
        })
      : null;
  $: steps = score ? stepsFromEvents(score) : [];
  $: bars = score ? getBars(score) : [];

  // The bars being worked on. A new drill starts with all of them.
  let sectionFrom = 1;
  let sectionTo = 1;
  let sectionKey = "";
  $: if (selectedDrill && bars.length) {
    const key = `${selectedDrill.id}:${bars.length}`;
    if (key !== sectionKey) {
      sectionKey = key;
      sectionFrom = 1;
      sectionTo = bars.length;
    }
  }
  $: if (sectionTo < sectionFrom) sectionTo = sectionFrom;
  $: wholePiece = sectionFrom === 1 && sectionTo === bars.length;

  /**
   * The beats to play on a given pass: the whole section, or — when
   * building it up — as many bars of it as that pass has earned.
   * @param {number} n passes already completed
   */
  function passWindow(n) {
    if (!bars.length) return { start: 0, end: 0, full: true, first: 1, last: 1 };
    const to = Math.min(sectionTo, bars.length);
    const from = Math.min(sectionFrom, to);
    const len = to - from + 1;
    const count = build === "off" ? len : Math.min(n + 1, len);
    const first = build === "backward" ? to - count + 1 : from;
    const last = build === "backward" ? to : from + count - 1;
    return {
      start: bars[first - 1].start,
      end: bars[last - 1].end,
      full: count === len,
      first,
      last,
    };
  }

  /** @param {number} beat */
  function isDownbeat(beat) {
    if (!score) return false;
    const into = (beat - score.pickupBeats) / score.barBeats;
    return Math.abs(into - Math.round(into)) < EPS;
  }

  // Passes completed in the current run, and how many of those moved the
  // tempo ladder (only full-section passes do).
  let pass = 0;
  let ladderStep = 0;
  /** The bars in play right now, while something is running.
   * @type {ReturnType<typeof passWindow> | null} */
  let liveWindow = null;

  // Playback state
  let isPlaying = false;
  let listenTempo = 0;
  /** @type {ReturnType<typeof setTimeout>[]} */
  let listenTimers = [];
  let samplerLoaded = false;

  // ── Active note ──────────────────────────────────────────────────────
  // Index of the note sounding now (Listen) or due now (Practice); -1 = none.
  let activeIndex = -1;
  // The left hand's own position; songs give each hand its own rhythm.
  let activeLeft = -1;
  /** Note elements of the rendered score, one list per hand, in time order.
   * @type {SVGGraphicsElement[][]} */
  let noteEls = [];
  /** @type {SVGRectElement | null} */
  let cursorEl = null;

  function collectNoteEls() {
    cursorEl = null;
    noteEls = notationContainer
      ? [0, 1].map((v) =>
          /** @type {SVGGraphicsElement[]} */ (
            Array.from(
              notationContainer.querySelectorAll(
                `.abcjs-note.abcjs-v${v}, .abcjs-rest.abcjs-v${v}`,
              ),
            )
          ),
        )
      : [];
  }

  /** Mark the active note in the chosen hand(s) and move the cursor band onto it. */
  function showActive(
    /** @type {number} */ index,
    /** @type {number} */ left,
    /** @type {string} */ which = hands,
  ) {
    if (!notationContainer) return;
    notationContainer
      .querySelectorAll(".active-note")
      .forEach((el) => el.classList.remove("active-note"));
    /** @type {SVGGraphicsElement[]} */
    const els = [];
    const rhEl = which !== "left" ? noteEls[0]?.[index] : null;
    const lhEl = which !== "right" ? noteEls[1]?.[left] : null;
    if (rhEl) els.push(rhEl);
    if (lhEl) els.push(lhEl);
    if (!els.length) {
      cursorEl?.remove();
      cursorEl = null;
      return;
    }
    els.forEach((el) => el.classList.add("active-note"));
    const svg = els[0].ownerSVGElement;
    if (!svg) return;
    const boxes = els.map((el) => el.getBBox());
    // The band sits on the right-hand note and spans both staves; a left-hand
    // note still being held from earlier does not stretch it sideways. With
    // one hand chosen it covers that hand's note alone.
    const x = boxes[0].x - 4;
    const right = boxes[0].x + boxes[0].width + 4;
    const y = Math.min(...boxes.map((b) => b.y)) - 6;
    const bottom = Math.max(...boxes.map((b) => b.y + b.height)) + 6;
    if (!cursorEl || cursorEl.ownerSVGElement !== svg) {
      cursorEl = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      cursorEl.setAttribute("class", "note-cursor");
      cursorEl.setAttribute("rx", "3");
      svg.insertBefore(cursorEl, svg.firstChild);
    }
    cursorEl.setAttribute("x", String(x));
    cursorEl.setAttribute("y", String(y));
    cursorEl.setAttribute("width", String(right - x));
    cursorEl.setAttribute("height", String(bottom - y));
  }
  $: showActive(activeIndex, activeLeft, hands);

  /** @param {number} rh @param {number} [lh] */
  function setActive(rh, lh = rh) {
    activeIndex = rh;
    activeLeft = lh;
  }

  // Bars outside the section (or not yet reached while building up) fade.
  $: shownWindow =
    liveWindow ??
    (bars.length && !wholePiece
      ? {
          start: bars[Math.min(sectionFrom, bars.length) - 1].start,
          end: bars[Math.min(sectionTo, bars.length) - 1].end,
        }
      : null);
  $: markSection(shownWindow, noteEls, score);

  /**
   * @param {{ start: number, end: number } | null} win
   * @param {SVGGraphicsElement[][]} els
   * @param {typeof score} sc
   */
  function markSection(win, els, sc) {
    if (!sc) return;
    [sc.rightHand, sc.leftHand].forEach((events, h) =>
      events.forEach((e, i) => {
        els[h]?.[i]?.classList.toggle(
          "outside",
          !!win && (e.t < win.start - EPS || e.t >= win.end - EPS),
        );
      }),
    );
  }

  // ── Picking bars by dragging across the score ────────────────────────
  /** @type {HTMLDivElement} */
  let wrapperEl;
  /** @type {{ x: number, y: number } | null} */
  let dragStart = null;
  let dragAnchor = 0;
  let dragging = false;
  // A drag ends with a click on whatever is under the pointer; ignore it.
  let justDragged = false;
  /** @type {{ rect: DOMRect, t: number }[]} */
  let dragRects = [];

  /** The bar (1-based) whose notes are nearest a point on screen.
   * @param {number} x @param {number} y */
  function barAt(x, y) {
    let best = null;
    let bestDistance = Infinity;
    for (const item of dragRects) {
      const r = item.rect;
      const dx = Math.max(0, r.left - x, x - r.right);
      const dy = Math.max(0, r.top - y, y - r.bottom);
      const distance = dx + dy;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = item;
      }
    }
    if (!best) return 0;
    const t = best.t;
    const index = bars.findIndex((b) => t >= b.start - EPS && t < b.end - EPS);
    return index + 1;
  }

  /** @param {PointerEvent} event */
  function onScoreDown(event) {
    if (event.button !== 0 || !score || bars.length < 2) return;
    const sc = score;
    dragRects = [sc.rightHand, sc.leftHand].flatMap((events, h) =>
      events.flatMap((e, i) => {
        const el = noteEls[h]?.[i];
        return el ? [{ rect: el.getBoundingClientRect(), t: e.t }] : [];
      }),
    );
    dragStart = { x: event.clientX, y: event.clientY };
    dragAnchor = barAt(event.clientX, event.clientY);
    dragging = false;
    window.addEventListener("pointermove", onScoreMove);
    window.addEventListener("pointerup", onScoreUp);
    window.addEventListener("pointercancel", onScoreUp);
  }

  /** @param {PointerEvent} event */
  function onScoreMove(event) {
    if (!dragStart || !dragAnchor) return;
    if (
      !dragging &&
      Math.hypot(event.clientX - dragStart.x, event.clientY - dragStart.y) < 6
    )
      return;
    dragging = true;
    const bar = barAt(event.clientX, event.clientY);
    if (!bar) return;
    sectionFrom = Math.min(dragAnchor, bar);
    sectionTo = Math.max(dragAnchor, bar);
  }

  function onScoreUp() {
    window.removeEventListener("pointermove", onScoreMove);
    window.removeEventListener("pointerup", onScoreUp);
    window.removeEventListener("pointercancel", onScoreUp);
    if (dragging) {
      // A picked section is there to be repeated.
      if (!wholePiece) loopOn = true;
      justDragged = true;
      setTimeout(() => (justDragged = false), 0);
    }
    dragStart = null;
    dragging = false;
  }

  function selectAll() {
    sectionFrom = 1;
    sectionTo = bars.length;
    build = "off";
  }

  // The section's own controls float just above its first bar.
  /** @type {{ x: number, y: number } | null} */
  let selPos = null;
  function placeSelBar() {
    selPos = null;
    if (!wrapperEl || !score || wholePiece || !bars.length) return;
    const start = bars[Math.min(sectionFrom, bars.length) - 1].start;
    const index = score.rightHand.findIndex((e) => e.t >= start - EPS);
    const el = noteEls[0]?.[index];
    if (!el) return;
    const note = el.getBoundingClientRect();
    const box = wrapperEl.getBoundingClientRect();
    selPos = {
      x: Math.max(4, note.left - box.left + wrapperEl.scrollLeft - 6),
      y: Math.max(2, note.top - box.top + wrapperEl.scrollTop - 44),
    };
  }
  $: sectionFrom, sectionTo, wholePiece, noteEls, score, placeSelBar();

  // The selected bars get a tinted band behind them, one per line of the
  // score, so the selection can be seen as it is dragged out.
  function drawSelection() {
    if (!notationContainer) return;
    notationContainer.querySelectorAll(".sel-band").forEach((el) => el.remove());
    if (!score || wholePiece || !bars.length) return;
    const start = bars[Math.min(sectionFrom, bars.length) - 1].start;
    const end = bars[Math.min(sectionTo, bars.length) - 1].end;
    /** @type {Map<string, { x: number, right: number, y: number, bottom: number, any: boolean, svg: SVGSVGElement | null }>} */
    const lines = new Map();
    [score.rightHand, score.leftHand].forEach((events, h) =>
      events.forEach((e, i) => {
        const el = noteEls[h]?.[i];
        if (!el) return;
        const line = /abcjs-l(\d+)/.exec(el.getAttribute("class") || "")?.[1] ?? "0";
        const box = el.getBBox();
        const row = lines.get(line) ?? {
          x: Infinity,
          right: -Infinity,
          y: Infinity,
          bottom: -Infinity,
          any: false,
          svg: el.ownerSVGElement,
        };
        // Every note on the line sets the band's height; only the selected
        // ones set how far it reaches sideways.
        row.y = Math.min(row.y, box.y);
        row.bottom = Math.max(row.bottom, box.y + box.height);
        if (e.t >= start - EPS && e.t < end - EPS) {
          row.any = true;
          row.x = Math.min(row.x, box.x);
          row.right = Math.max(row.right, box.x + box.width);
        }
        lines.set(line, row);
      }),
    );
    for (const row of lines.values()) {
      if (!row.any || !row.svg) continue;
      const band = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      band.setAttribute("class", "sel-band");
      band.setAttribute("rx", "4");
      band.setAttribute("x", String(row.x - 8));
      band.setAttribute("y", String(row.y - 8));
      band.setAttribute("width", String(row.right - row.x + 16));
      band.setAttribute("height", String(row.bottom - row.y + 16));
      row.svg.insertBefore(band, row.svg.firstChild);
    }
  }
  $: sectionFrom, sectionTo, wholePiece, noteEls, score, drawSelection();

  // ── Tips ─────────────────────────────────────────────────────────────
  // Shown once on a first visit, and from the "?" button after that.
  let tipsOpen = false;
  /** @type {HTMLDivElement} */
  let tipsEl;
  const tips = [
    {
      icon: ["M3 12h18", "M7 8l-4 4 4 4", "M17 8l4 4-4 4"],
      text: "Drag across the score to pick the bars to work on",
    },
    {
      icon: ["M9 18V5l12-2v13", "M9 18a3 3 0 1 1-6 0a3 3 0 0 1 6 0z", "M21 16a3 3 0 1 1-6 0a3 3 0 0 1 6 0z"],
      text: "Click any note to hear it",
    },
    {
      icon: ["M22 9v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9"],
      text: "Space starts and stops; R starts again from the top",
    },
    {
      icon: ["M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z", "M6 10h.01", "M10 10h.01", "M14 10h.01", "M18 10h.01", "M7 14h10"],
      text: "While practising, tap F (left hand) and J (right) in time to be scored",
    },
    {
      icon: ["M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z", "M9 4v9", "M15 4v9", "M9 13v7", "M15 13v7"],
      text: "Connect a MIDI keyboard under options to be checked on the notes too",
    },
    {
      icon: ["M3 17l6-6 4 4 8-8", "M15 7h6v6"],
      text: "To start slow and speed up each time round, set the metronome (gear) to progressive, stepping after each pass",
    },
  ];
  function closeTips() {
    tipsOpen = false;
    try {
      localStorage.setItem("scale-pro-tips-seen", "1");
    } catch {}
  }

  // ── Options menu ─────────────────────────────────────────────────────
  let menuOpen = false;
  /** @type {HTMLDivElement} */
  let menuEl;
  /** @param {Event} event */
  function closeMenuOutside(event) {
    const target = /** @type {Node} */ (event.target);
    if (menuOpen && menuEl && !menuEl.contains(target)) menuOpen = false;
    if (tipsOpen && tipsEl && !tipsEl.contains(target)) closeTips();
  }

  // ── Sound ────────────────────────────────────────────────────────────
  /**
   * @param {{ rest: boolean, len: number, notes: Array<{ name: string, octave: number }> } | undefined} event
   * @param {number} beatMs
   * @param {number} [velocity]
   */
  function sound(event, beatMs, velocity = 0.7) {
    if (!event || event.rest || !samplerLoaded) return;
    pianoSampler.playChord(
      event.notes.map((n) => ({ note: n.name, octave: n.octave })),
      velocity,
      Math.max(0.08, ((event.len * beatMs) / 1000) * 0.92),
    );
  }

  /** Sound the hand the player is not playing.
   * @param {{ rh?: number, lh?: number }} step @param {number} beatMs */
  function soundOther(step, beatMs) {
    if (!score) return;
    if (hands === "left") sound(score.rightHand[step.rh ?? -1], beatMs);
    else if (hands === "right") sound(score.leftHand[step.lh ?? -1], beatMs);
  }

  /** Sound the hand(s) the player is playing, softly, to play along with.
   * @param {{ rh?: number, lh?: number }} step @param {number} beatMs */
  function soundMine(step, beatMs) {
    if (!score) return;
    if (hands !== "left") sound(score.rightHand[step.rh ?? -1], beatMs, 0.45);
    if (hands !== "right") sound(score.leftHand[step.lh ?? -1], beatMs, 0.45);
  }

  // ── Scoring ──────────────────────────────────────────────────────────
  // In Practice, taps on F (left hand) and J (right hand) and notes from a
  // MIDI keyboard are matched against the notes that were due.
  /** @typedef {{ time: number, hand: "rh" | "lh", pcs: Set<number>, el?: SVGGraphicsElement, matched: boolean, tol: number }} Expected */
  /** @type {Expected[]} */
  let expected = [];
  /** Inputs that arrived a moment before their note was due.
   * @type {{ time: number, hand: "rh" | "lh" | null, pc: number | null, used: boolean }[]} */
  let earlyInputs = [];
  /** @type {ReturnType<typeof setTimeout>[]} */
  let scoreTimers = [];
  // Nothing is marked as missed until the player has given some input —
  // someone at an acoustic piano should not see a page of red.
  let inputSeen = false;
  let passStats = { hit: 0, miss: 0, wrong: 0, lateSum: 0 };
  /** @type {{ hit: number, total: number, wrong: number, avg: number } | null} */
  let lastPass = null;
  let cleanStreak = 0;
  let passesDone = 0;

  function resetStats() {
    scoreTimers.forEach(clearTimeout);
    scoreTimers = [];
    expected = [];
    earlyInputs = [];
    inputSeen = false;
    passStats = { hit: 0, miss: 0, wrong: 0, lateSum: 0 };
    lastPass = null;
    cleanStreak = 0;
    passesDone = 0;
  }

  function beginPass() {
    passStats = { hit: 0, miss: 0, wrong: 0, lateSum: 0 };
    notationContainer
      ?.querySelectorAll(".hit, .miss")
      .forEach((el) => el.classList.remove("hit", "miss"));
  }

  /** Close the books on a pass. Returns whether it was good enough to move on. */
  function finishPass() {
    passesDone++;
    if (!inputSeen) return true;
    const total = passStats.hit + passStats.miss;
    const clean = passStats.miss === 0 && passStats.wrong === 0 && total > 0;
    cleanStreak = clean ? cleanStreak + 1 : 0;
    lastPass = {
      hit: passStats.hit,
      total,
      wrong: passStats.wrong,
      avg: passStats.hit ? passStats.lateSum / passStats.hit : 0,
    };
    return total > 0 && passStats.hit / total >= 0.9 && passStats.wrong <= 1;
  }

  /** @param {Expected} x @param {number} delta ms late (negative = early) */
  function markHit(x, delta) {
    x.matched = true;
    passStats.hit++;
    passStats.lateSum += delta;
    passStats = passStats;
    x.el?.classList.add("hit");
  }

  /** A note of the chosen hand(s) is due at `time`.
   * @param {{ rh?: number, lh?: number }} step @param {number} time @param {number} beatMs */
  function expectStep(step, time, beatMs) {
    if (!score) return;
    const now = performance.now();
    expected = expected.filter((x) => now - x.time < 2000);
    const tol = Math.min(160, Math.max(60, 0.2 * beatMs));
    /** @type {Array<["rh" | "lh", number | undefined, boolean]>} */
    const sides = [
      ["rh", step.rh, hands !== "left"],
      ["lh", step.lh, hands !== "right"],
    ];
    for (const [hand, idx, on] of sides) {
      const e = (hand === "rh" ? score.rightHand : score.leftHand)[idx ?? -1];
      if (!on || !e || e.rest) continue;
      /** @type {Expected} */
      const x = {
        time,
        hand,
        pcs: new Set(e.notes.map((n) => n.midi % 12)),
        el: noteEls[hand === "rh" ? 0 : 1]?.[idx ?? -1],
        matched: false,
        tol,
      };
      expected.push(x);
      // Played a touch early? It is already waiting.
      const early = earlyInputs.find(
        (i) =>
          !i.used &&
          time - i.time <= tol &&
          (i.hand === null || i.hand === hand) &&
          (i.pc === null || x.pcs.has(i.pc)),
      );
      if (early) {
        early.used = true;
        markHit(x, early.time - time);
        continue;
      }
      scoreTimers.push(
        setTimeout(() => {
          if (x.matched || !inputSeen) return;
          x.matched = true;
          passStats.miss++;
          passStats = passStats;
          x.el?.classList.add("miss");
        }, time - now + tol + 10),
      );
    }
  }

  /**
   * The player did something: a tap for one hand, or a MIDI note.
   * @param {"rh" | "lh" | null} hand @param {number | null} pc pitch class
   */
  function judge(hand, pc) {
    inputSeen = true;
    const now = performance.now();
    /** @type {Expected | null} */
    let best = null;
    for (const x of expected) {
      if (x.matched) continue;
      if (hand && x.hand !== hand) continue;
      if (pc !== null && !x.pcs.has(pc)) continue;
      const d = Math.abs(now - x.time);
      if (d <= x.tol && (!best || d < Math.abs(now - best.time))) best = x;
    }
    if (best) {
      markHit(best, now - best.time);
      return;
    }
    // Another note of a chord that has already been counted.
    const inChord = () =>
      pc !== null &&
      expected.some(
        (x) => x.matched && x.pcs.has(pc) && Math.abs(now - x.time) <= x.tol * 1.5,
      );
    if (inChord()) return;
    // Possibly just early: give the note 170 ms to come due.
    const input = { time: now, hand, pc, used: false };
    earlyInputs = [...earlyInputs.filter((i) => now - i.time < 500), input];
    scoreTimers.push(
      setTimeout(() => {
        if (input.used || inChord()) return;
        passStats.wrong++;
        passStats = passStats;
      }, 170),
    );
  }

  // ── Practice with the metronome ──────────────────────────────────────
  // The metronome reports each beat; step through the notes that fall
  // inside it so the cursor keeps time with the click.
  let beatInPass = 0;
  /** @type {ReturnType<typeof setTimeout>[]} */
  let practiceTimers = [];

  function clearPractice() {
    practiceTimers.forEach(clearTimeout);
    practiceTimers = [];
  }

  /** Called on every metronome beat while practising.
   * @param {{ bpm: number, first: boolean }} beat */
  export function practiceBeat(beat) {
    clearPractice();
    if (isPlaying || waitOn) return; // something else has the cursor
    const sc = score;
    if (!sc || !steps.length) return;
    if (beat.first) {
      pass = 0;
      ladderStep = 0;
      beatInPass = 0;
      resetStats();
    }
    let tempo = beat.bpm;
    let win = passWindow(pass);
    if (beatInPass >= Math.max(1, Math.ceil(win.end - win.start - EPS))) {
      // The pass is over. Move the tempo up only once the whole section is
      // in play and, if the player is being scored, was played well.
      const good = finishPass();
      if (ladder && win.full && good) {
        ladderStep++;
        tempo = stepTempo() ?? tempo;
      }
      pass++;
      beatInPass = 0;
      win = passWindow(pass);
    }
    liveWindow = win;
    if (beatInPass === 0) {
      setActive(-1);
      beginPass();
    }
    const k = win.start + beatInPass;
    const beatMs = 60000 / tempo;
    const now = performance.now();
    // Every note that starts inside this beat, at its place in the beat.
    for (const step of steps) {
      if (step.t < k - EPS || step.t >= k + 1 - EPS || step.t >= win.end - EPS)
        continue;
      const delay = Math.max(0, (step.t - k) * beatMs);
      expectStep(step, now + delay, beatMs);
      const go = () => {
        setActive(step.rh ?? activeIndex, step.lh ?? activeLeft);
        if (playAlong) soundMine(step, beatMs);
        if (accompany) soundOther(step, beatMs);
      };
      if (delay < 1) go();
      else practiceTimers.push(setTimeout(go, delay));
    }
    beatInPass++;
  }

  // ── Practice at your own pace (wait mode) ────────────────────────────
  // The cursor sits on the next note and moves when it is played: on a MIDI
  // keyboard the right keys are needed; without one, F and J step the hands.
  let waitOn = false;
  /** @type {Array<{ t: number, rh?: number, lh?: number }>} */
  let waitSteps = [];
  let waitPos = 0;
  /** MIDI notes played since the cursor arrived. @type {number[]} */
  let waitPressed = [];
  let waitSlip = false;
  /** @type {ReturnType<typeof setTimeout>[]} */
  let waitTimers = [];

  /** The notes the chosen hand(s) must play at a step, per hand.
   * @param {{ rh?: number, lh?: number }} step */
  function needs(step) {
    const of = (/** @type {any} */ e) =>
      e && !e.rest ? e.notes.map((/** @type {any} */ n) => n.midi) : [];
    return {
      rh: hands !== "left" && score ? of(score.rightHand[step.rh ?? -1]) : [],
      lh: hands !== "right" && score ? of(score.leftHand[step.lh ?? -1]) : [],
    };
  }

  function startWait() {
    if (!score || waitOn) return;
    if (isPlaying) stopPlayback();
    waitOn = true;
    pass = 0;
    ladderStep = 0;
    resetStats();
    inputSeen = true;
    waitPass();
  }

  function waitPass() {
    const win = passWindow(pass);
    liveWindow = win;
    beginPass();
    waitSteps = steps.filter((s) => {
      if (s.t < win.start - EPS || s.t >= win.end - EPS) return false;
      const n = needs(s);
      return n.rh.length + n.lh.length > 0;
    });
    waitPos = 0;
    waitPressed = [];
    waitSlip = false;
    if (!waitSteps.length) {
      stopWait();
      return;
    }
    setActive(-1);
    showWaitStep();
  }

  function showWaitStep() {
    const s = waitSteps[waitPos];
    if (s) setActive(s.rh ?? activeIndex, s.lh ?? activeLeft);
  }

  /** @param {{ rh?: number, lh?: number }} step @param {string} cls */
  function markStep(step, cls) {
    if (hands !== "left") noteEls[0]?.[step.rh ?? -1]?.classList.add(cls);
    if (hands !== "right") noteEls[1]?.[step.lh ?? -1]?.classList.add(cls);
  }

  /** A MIDI note arrived while the cursor is waiting. @param {number} midi */
  function waitNote(midi) {
    const s = waitSteps[waitPos];
    if (!s) return;
    const n = needs(s);
    const need = [...n.rh, ...n.lh];
    if (!need.some((m) => m % 12 === midi % 12)) {
      waitSlip = true;
      passStats.wrong++;
      passStats = passStats;
      return;
    }
    if (!waitPressed.includes(midi)) waitPressed.push(midi);
    // Any octave will do, but every note needs a key of its own.
    /** @param {number[]} list */
    const tally = (list) => {
      /** @type {Record<number, number>} */
      const count = {};
      list.forEach((m) => (count[m % 12] = (count[m % 12] || 0) + 1));
      return count;
    };
    const want = tally(need);
    const have = tally(waitPressed);
    if (Object.keys(want).every((pc) => (have[+pc] || 0) >= want[+pc]))
      advanceWait();
  }

  /** No keyboard: F / J say "I played that hand's note". @param {"rh" | "lh"} hand */
  function waitTap(hand) {
    const s = waitSteps[waitPos];
    if (!s) return;
    const n = needs(s);
    if (!n[hand].length) return;
    n[hand].forEach((/** @type {number} */ m) => waitPressed.push(m));
    const other = hand === "rh" ? n.lh : n.rh;
    if (other.every((/** @type {number} */ m) => waitPressed.includes(m)))
      advanceWait();
  }

  function advanceWait() {
    const s = waitSteps[waitPos];
    markStep(s, waitSlip ? "miss" : "hit");
    if (waitSlip) passStats.miss++;
    else passStats.hit++;
    passStats = passStats;
    const next = waitSteps[waitPos + 1];
    if (accompany && hands !== "both" && liveWindow) {
      // The other hand plays what it has between this note and the next.
      const until = next ? next.t : liveWindow.end;
      const beatMs = 60000 / bpm;
      for (const o of steps) {
        if (o.t < s.t - EPS || o.t >= until - EPS) continue;
        waitTimers.push(
          setTimeout(() => soundOther(o, beatMs), (o.t - s.t) * beatMs),
        );
      }
    }
    waitPos++;
    waitPressed = [];
    waitSlip = false;
    if (next) {
      showWaitStep();
      return;
    }
    finishPass();
    pass++;
    waitTimers.push(setTimeout(waitPass, 500));
  }

  function stopWait() {
    if (!waitOn) return;
    waitOn = false;
    waitTimers.forEach(clearTimeout);
    waitTimers = [];
    waitSteps = [];
    liveWindow = null;
    setActive(-1);
  }

  function togglePractice() {
    if (inputMode === "wait") {
      if (waitOn) stopWait();
      else startWait();
    } else {
      dispatch("toggle-practice");
    }
  }

  $: practiceOn = isPracticing || isCountdown || waitOn;

  // Metronome practice stopped: put the cursor away.
  $: if (!isPracticing) {
    clearPractice();
    beatInPass = 0;
    if (!isPlaying && !waitOn) {
      setActive(-1);
      liveWindow = null;
    }
  }

  // ── Keyboard: F and J are the two hands ──────────────────────────────
  /** @param {KeyboardEvent} event */
  function onKeyDown(event) {
    if (event.key === "Escape" && (menuOpen || tipsOpen)) {
      menuOpen = false;
      if (tipsOpen) closeTips();
      return;
    }
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key !== "f" && key !== "j" && key !== "r") return;
    const target = /** @type {HTMLElement} */ (event.target);
    if (
      target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.tagName === "SELECT" ||
      target.isContentEditable
    )
      return;
    if (key === "r") {
      if (!visible) return;
      event.preventDefault();
      restart();
      return;
    }
    const hand = key === "f" ? "lh" : "rh";
    if (waitOn) {
      event.preventDefault();
      waitTap(hand);
    } else if (isPracticing && visible) {
      event.preventDefault();
      if ((hand === "lh" && hands === "right") || (hand === "rh" && hands === "left"))
        return;
      judge(hand, null);
    }
  }

  // ── Transport: restart, and play / stop from anywhere ────────────────
  // Whichever of Listen and Practice ran last; play starts that one again.
  /** @type {"listen" | "practice"} */
  let lastMode = "listen";
  $: if (isPlaying) lastMode = "listen";
  $: if (practiceOn) lastMode = "practice";

  function startLast() {
    if (!score) return;
    if (lastMode === "listen") startPlayback();
    else togglePractice();
  }

  function stopAll() {
    if (isPlaying) stopPlayback();
    if (waitOn) stopWait();
    if (isPracticing || isCountdown) dispatch("toggle-practice");
  }

  /** Play / pause: stop what is running, or start the last mode. */
  function transportToggle() {
    if (isPlaying || practiceOn) stopAll();
    else startLast();
  }

  /** R: start what is running again from the top (or start the last mode). */
  function restart() {
    if (isPlaying) {
      stopPlayback();
      startPlayback();
    } else if (waitOn) {
      stopWait();
      startWait();
    } else if (isPracticing || isCountdown) {
      clearPractice();
      beatInPass = 0;
      setActive(-1);
      // Stop the metronome and start it again, count-in and all.
      dispatch("toggle-practice");
      dispatch("toggle-practice");
    } else startLast();
  }

  // ── MIDI keyboard ────────────────────────────────────────────────────
  /** @type {"off" | "on" | "denied" | "unsupported"} */
  let midiState = "off";
  /** @type {any} */
  let midiAccess = null;
  /** @type {string[]} */
  let midiNames = [];

  async function connectMidi() {
    // @ts-ignore - Web MIDI is not in every browser
    if (typeof navigator === "undefined" || !navigator.requestMIDIAccess) {
      midiState = "unsupported";
      return;
    }
    try {
      // @ts-ignore
      midiAccess = await navigator.requestMIDIAccess();
      midiAccess.onstatechange = refreshMidi;
      refreshMidi();
    } catch {
      midiState = "denied";
    }
  }

  function refreshMidi() {
    if (!midiAccess) return;
    const inputs = [...midiAccess.inputs.values()].filter(
      (/** @type {any} */ i) => i.state === "connected",
    );
    inputs.forEach((/** @type {any} */ i) => (i.onmidimessage = onMidi));
    midiNames = inputs.map((/** @type {any} */ i) => i.name || "MIDI input");
    midiState = "on";
  }

  // Transport buttons. MIDI Start / Continue toggle and Stop stops on any
  // keyboard; buttons that send something else (a controller change, say)
  // can be taught under options.
  /** @typedef {"play" | "stop" | "restart"} TransportAction */
  /** @type {Partial<Record<TransportAction, string>>} */
  let midiButtons = {};
  try {
    midiButtons = JSON.parse(localStorage.getItem("scale-pro-midi-buttons") || "{}") || {};
  } catch {}
  /** @type {TransportAction[]} */
  const TRANSPORT = ["play", "stop", "restart"];
  /** The button being taught, waiting for its press. @type {TransportAction | null} */
  let learning = null;

  /** A press on a teachable button, as a key, or null for anything else.
   * @param {Uint8Array} data */
  function buttonKey(data) {
    const [status, d1, d2] = data;
    const command = status & 0xf0;
    // Presses only: a controller going up, a note going down, a program.
    if (command === 0xb0 && d2 > 0) return `${status}:${d1}`;
    if (command === 0x90 && d2 > 0) return `${status}:${d1}`;
    if (command === 0xc0) return `${status}:${d1}`;
    return null;
  }

  /** @param {TransportAction} action */
  function runTransport(action) {
    if (!visible) return;
    if (action === "play") transportToggle();
    else if (action === "stop") stopAll();
    else restart();
  }

  /** @param {TransportAction} action */
  function learnButton(action) {
    learning = learning === action ? null : action;
  }

  function forgetButtons() {
    midiButtons = {};
    learning = null;
    try {
      localStorage.removeItem("scale-pro-midi-buttons");
    } catch {}
  }

  /** @param {{ data: Uint8Array }} message */
  function onMidi(message) {
    const [status, note, velocity] = message.data;
    // System real-time: Start, Continue, Stop. (Clock and sensing ignored.)
    if (status === 0xfa || status === 0xfb) return runTransport("play");
    if (status === 0xfc) return runTransport("stop");
    if (status >= 0xf0) return;
    const key = buttonKey(message.data);
    if (learning) {
      if (!key) return;
      const action = learning;
      // One button, one job.
      for (const a of TRANSPORT)
        if (midiButtons[a] === key) delete midiButtons[a];
      midiButtons = { ...midiButtons, [action]: key };
      learning = null;
      try {
        localStorage.setItem("scale-pro-midi-buttons", JSON.stringify(midiButtons));
      } catch {}
      return;
    }
    if (key) {
      const hit = TRANSPORT.find((a) => midiButtons[a] === key);
      if (hit) return runTransport(hit);
    }
    const command = status & 0xf0;
    if (command === 0x90 && velocity > 0) midiNoteOn(note, velocity);
    else if (command === 0x80 || command === 0x90) midiNoteOff(note);
  }

  /** @param {number} midi @param {number} velocity */
  function midiNoteOn(midi, velocity) {
    if (monitor && samplerLoaded)
      pianoSampler.playNote(
        NOTE_NAMES[midi % 12],
        Math.floor(midi / 12) - 1,
        0.3 + (0.6 * velocity) / 127,
        0,
      );
    if (!visible) return;
    if (waitOn) waitNote(midi);
    else if (isPracticing && !isPlaying) judge(null, midi % 12);
  }

  /** @param {number} midi */
  function midiNoteOff(midi) {
    if (monitor && samplerLoaded)
      pianoSampler.stopNote(NOTE_NAMES[midi % 12], Math.floor(midi / 12) - 1);
  }

  onMount(() => {
    window.addEventListener("keydown", onKeyDown);
    try {
      tipsOpen = !localStorage.getItem("scale-pro-tips-seen");
    } catch {}
    // Capture phase: the window this app sits in swallows pointerdown.
    window.addEventListener("pointerdown", closeMenuOutside, true);
    // The score is redrawn to fit when its container changes size.
    const resized = new ResizeObserver(() => placeSelBar());
    if (wrapperEl) resized.observe(wrapperEl);
    // Reconnect quietly if MIDI was allowed on an earlier visit.
    navigator.permissions
      // @ts-ignore - "midi" is not in the PermissionName list
      ?.query({ name: "midi" })
      .then((status) => {
        if (status.state === "granted") connectMidi();
      })
      .catch(() => {});

    (async () => {
      // Dynamically import abcjs (it's a browser-only library)
      const abcModule = await import("abcjs");
      abcjs = abcModule.default;
      renderNotation();

      // Initialize or wait for piano sampler
      if (pianoSampler.isLoaded) {
        samplerLoaded = true;
      } else {
        if (!pianoSampler.isLoading) {
          await pianoSampler.init();
        } else {
          await pianoSampler.whenLoaded();
        }
        samplerLoaded = pianoSampler.isLoaded;
      }
    })();

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", closeMenuOutside, true);
      resized.disconnect();
    };
  });

  onDestroy(() => {
    stopPlayback();
    stopWait();
    clearPractice();
    scoreTimers.forEach(clearTimeout);
    if (midiAccess) {
      midiAccess.onstatechange = null;
      for (const input of midiAccess.inputs.values()) input.onmidimessage = null;
    }
  });

  /**
   * Initialize audio context for metronome
   */
  function initAudioContext() {
    if (!audioContext) {
      // @ts-ignore - webkitAudioContext is a legacy API
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    return audioContext;
  }
  
  /**
   * Create a metronome sound
   * @param {number} frequency - Sound frequency in Hz
   * @param {number} duration - Sound duration in seconds
   * @param {OscillatorType} type - Oscillator type
   */
  function createSound(frequency, duration, type) {
    const ctx = initAudioContext();
    if (!ctx) return;
    
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);
    
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
    
    gainNode.gain.setValueAtTime(0.3, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + duration);
    
    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + duration);
  }
  
  /**
   * Play a metronome beat
   * @param {boolean} isAccent - Whether this is an accented beat
   */
  function playMetronomeBeat(isAccent = false) {
    switch (soundType) {
      case "tick":
        createSound(isAccent ? 800 : 600, 0.05, "sine");
        break;
      case "click":
        createSound(isAccent ? 1000 : 800, 0.02, "square");
        break;
      case "beep":
        createSound(isAccent ? 600 : 400, 0.1, "sine");
        break;
      case "wood":
        createSound(isAccent ? 200 : 150, 0.08, "sawtooth");
        break;
      default:
        createSound(isAccent ? 800 : 600, 0.05, "sine");
    }
  }
  
  // ── Listen ───────────────────────────────────────────────────────────
  function startPlayback() {
    if (!samplerLoaded || isPlaying || !score || !steps.length) return;
    initAudioContext();
    isPlaying = true;
    pass = 0;
    ladderStep = 0;
    listenPass();
  }

  /** Play the bars in play once, then go round again or stop. */
  function listenPass() {
    const sc = score;
    if (!sc) return stopPlayback();
    const win = passWindow(pass);
    liveWindow = win;
    listenTempo =
      ladder && ladderSpec
        ? ladderSpec.final >= ladderSpec.start
          ? Math.min(ladderSpec.final, ladderSpec.start + ladderSpec.step * ladderStep)
          : Math.max(ladderSpec.final, ladderSpec.start - ladderSpec.step * ladderStep)
        : playbackBpm;
    const beatMs = 60000 / listenTempo;
    listenTimers = [];
    setActive(-1);
    /** @param {number} t @param {() => void} fn */
    const at = (t, fn) =>
      listenTimers.push(setTimeout(fn, (t - win.start) * beatMs));
    for (const step of steps) {
      if (step.t < win.start - EPS || step.t >= win.end - EPS) continue;
      at(step.t, () => {
        setActive(step.rh ?? activeIndex, step.lh ?? activeLeft);
        if (hands !== "left") sound(sc.rightHand[step.rh ?? -1], beatMs);
        if (hands !== "right") sound(sc.leftHand[step.lh ?? -1], beatMs);
      });
    }
    // The click is checked as each beat comes, so it can be switched on or
    // off mid-pass.
    for (let b = Math.ceil(win.start - EPS); b < win.end - EPS; b++)
      at(b, () => listenClick && playMetronomeBeat(isDownbeat(b)));
    at(win.end, () => {
      if (loopOn && isPlaying) {
        if (win.full) ladderStep++;
        pass++;
        listenPass();
      } else {
        // Let the last note ring before the sampler is silenced.
        listenTimers.push(setTimeout(stopPlayback, 150));
      }
    });
  }

  function stopPlayback() {
    const was = isPlaying;
    isPlaying = false;
    listenTimers.forEach(clearTimeout);
    listenTimers = [];
    if (!was) return;
    if (!practiceOn) {
      setActive(-1);
      liveWindow = null;
    }
    pianoSampler.stopAll();
  }

  /** Clicking a note in the score sounds it (a chord sounds whole).
   * @param {MouseEvent} event */
  function playClickedNote(event) {
    if (justDragged || !samplerLoaded || !score) return;
    const el = /** @type {Element} */ (event.target).closest?.(".abcjs-note");
    if (!el) return;
    const hand = noteEls.findIndex((list) => list.includes(/** @type {any} */ (el)));
    if (hand < 0) return;
    const index = noteEls[hand].indexOf(/** @type {any} */ (el));
    const note = (hand === 0 ? score.rightHand : score.leftHand)[index];
    if (!note || note.rest) return;
    pianoSampler.playChord(
      note.notes.map((n) => ({ note: n.name, octave: n.octave })),
      0.7,
      0.8,
    );
  }

  /**
   * The spacebar: stop whatever this component is running, or start wait
   * mode. Returns false when the metronome should take the key instead.
   */
  export function handleSpace() {
    if (isPlaying) {
      stopPlayback();
      return true;
    }
    if (waitOn) {
      stopWait();
      return true;
    }
    if (inputMode === "wait" && visible && !practiceOn && score) {
      startWait();
      return true;
    }
    return false;
  }

  function togglePlayback() {
    if (isPlaying) {
      stopPlayback();
    } else {
      startPlayback();
    }
  }

  function renderNotation() {
    if (!abcjs || !notationContainer || !selectedDrill || !selectedKey || !selectedScale) {
      return;
    }

    try {
      const abc = drillToAbc(selectedDrill, selectedKey, selectedScale.intervals, {
        octave: 4,
        showFullExercise,
        barsToShow,
        noteNames: showNames,
        fingering: showFingers,
        rhythm: effRhythm,
      });

      abcjs.renderAbc(notationContainer, abc, {
        responsive: "resize",
        add_classes: true,
        staffwidth: 800,
        wrap: {
          minSpacing: 1.5,
          maxSpacing: 2.5,
          preferredMeasuresPerLine: 4,
        },
      });
      // A fresh score: find its notes again and restore the cursor.
      collectNoteEls();
      showActive(activeIndex, activeLeft);
      drawSelection();
    } catch (error) {
      console.error("Error rendering notation:", error);
    }
  }

  // Draw the score again whenever what it shows changes. It is laid out
  // against its container's width, which is zero while the tab is hidden,
  // so coming into view counts as a change too.
  $: renderKey = [
    selectedDrill?.id,
    selectedKey,
    selectedScale?.name,
    showNames,
    showFingers,
    effRhythm,
    visible,
  ].join("|");
  $: if (abcjs && renderKey && visible) renderNotation();

  // Leaving the tab stops whatever is running here.
  $: if (!visible) {
    if (isPlaying) stopPlayback();
    if (waitOn) stopWait();
  }

  // Get preview text
  $: patternPreview = (() => {
    if (!selectedDrill || !selectedKey || !selectedScale) return "";

    if (selectedDrill.type === "song") return "";
    const pattern = getDrillPattern(selectedDrill, selectedKey, selectedScale.intervals);

    // Chord progressions have a different structure
    if (selectedDrill.type === "chord-progression") {
      return pattern
        .map((/** @type {any} */ chord) =>
          chord.notes.map((/** @type {any} */ n) => n.name).join(""),
        )
        .join(" → ");
    }

    return formatNoteNames(pattern);
  })();

  // Stop when the drill, key, scale or rhythm actually changes.
  $: playbackKey = `${selectedDrill?.name}-${selectedKey}-${selectedScale?.name}-${effRhythm}`;

  let lastPlaybackKey = "";
  $: if (playbackKey !== lastPlaybackKey) {
    if (lastPlaybackKey !== "") {
      if (isPlaying) stopPlayback();
      if (waitOn) stopWait();
    }
    lastPlaybackKey = playbackKey;
  }

  $: passLabel = liveWindow
    ? liveWindow.first === liveWindow.last
      ? `bar ${liveWindow.first}`
      : `bars ${liveWindow.first}–${liveWindow.last}`
    : "";
</script>

<div class="drill-notation">
  <!-- One toolbar: what to play on the left, the metronome and transport on
       the right. Only one of Listen / Practice runs at a time: the running
       one turns into Stop and the other is disabled until it finishes. -->
  <div class="toolbar">
    <div class="pickers">
      <span class="toolbar-label">drill</span>
      <select
        aria-label="Drill category"
        id="category-select"
        bind:value={selectedCategory}
        disabled={!selectedKey || !selectedScale}
      >
        {#each categories as category}
          <option value={category.id}>{category.name}</option>
        {/each}
      </select>
      <select
        aria-label="Drill"
        id="drill-select"
        class="drill-select"
        bind:value={selectedDrill}
        disabled={!selectedKey || !selectedScale}
      >
        {#if drillGroups}
          {#each drillGroups as group}
            <optgroup label={group.level}>
              {#each group.drills as drill}
                <option value={drill}>{drill.name}</option>
              {/each}
            </optgroup>
          {/each}
        {:else}
          {#each drills as drill}
            <option value={drill}>{drill.name}</option>
          {/each}
        {/if}
      </select>
    </div>

    <div class="transport">
      <div class="hands" role="group" aria-label="Hands">
        {#each handOptions as option}
          <button
            type="button"
            class="hand"
            class:on={hands === option.id}
            aria-pressed={hands === option.id}
            aria-label={option.label}
            title={option.label}
            on:click={() => setHands(option.id)}
          >
            <svg
              viewBox={option.id === "both" ? "0 0 46 24" : "0 0 24 24"}
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <!-- The outline is a right hand seen from above, thumb inward;
                   mirrored, it is the left. -->
              {#if option.id !== "right"}
                <g transform="translate(24 0) scale(-1 1)">
                  {#each handPaths as d}<path {d} />{/each}
                </g>
              {/if}
              {#if option.id !== "left"}
                <g transform={option.id === "both" ? "translate(22 0)" : null}>
                  {#each handPaths as d}<path {d} />{/each}
                </g>
              {/if}
            </svg>
          </button>
        {/each}
      </div>
      <slot name="metronome" />
      <button
        type="button"
        class="tbtn"
        class:stop={isPlaying}
        disabled={!samplerLoaded || !selectedKey || !selectedScale || practiceOn}
        title={practiceOn
          ? "Stop practising to listen"
          : "Hear it played at the metronome tempo"}
        on:click={togglePlayback}
      >
        {isPlaying ? "■ stop" : "♪ listen"}
      </button>
      <button
        type="button"
        class="tbtn primary"
        class:stop={practiceOn}
        disabled={!selectedKey || !selectedScale || isPlaying}
        title={isPlaying
          ? "Stop listening to practise"
          : inputMode === "wait"
            ? "The cursor waits for each note you play"
            : "Start the metronome and follow the notes"}
        on:click={togglePractice}
      >
        {practiceOn ? "■ stop" : "▶ practice"}
      </button>
      <div class="menu-wrap" bind:this={menuEl}>
        <button
          type="button"
          class="obtn"
          class:on={menuOpen}
          aria-haspopup="true"
          aria-expanded={menuOpen}
          disabled={!selectedKey || !selectedScale}
          on:click={() => (menuOpen = !menuOpen)}
        >
          options ▾
        </button>
        {#if menuOpen}
          <div class="menu" role="group" aria-label="Practice options">
            <label class="row">
              <span>practice</span>
              <select bind:value={inputMode} disabled={practiceOn}>
                <option value="tempo">with the metronome</option>
                <option value="wait">wait for my notes</option>
              </select>
            </label>
            {#if rhythmOk}
              <label class="row">
                <span>rhythm</span>
                <select bind:value={rhythm}>
                  {#each RHYTHMS as r}<option value={r.id}>{r.name}</option>{/each}
                </select>
              </label>
            {/if}
            <label
              class="row"
              title={isSong
                ? "Hear the metronome click while a song plays"
                : "Hear the metronome click while an exercise plays"}
            >
              <span>click when listening</span>
              <input
                type="checkbox"
                checked={listenClick}
                on:change={(e) => setListenClick(e.currentTarget.checked)}
              />
            </label>
            <label
              class="row"
              title={inputMode === "wait"
                ? "Only when practising with the metronome"
                : "The app plays your part softly while you practise, to play along with"}
            >
              <span>play along</span>
              <input
                type="checkbox"
                checked={playAlong}
                disabled={inputMode === "wait"}
                on:change={(e) => setPlayAlong(e.currentTarget.checked)}
              />
            </label>
            <label
              class="row"
              title={hands === "both"
                ? "Choose one hand to practise; the app can then play the other"
                : "While you practise one hand, the app plays the other"}
            >
              <span>play the other hand</span>
              <input
                type="checkbox"
                bind:checked={accompany}
                disabled={hands === "both"}
              />
            </label>
            <label class="row">
              <span>note names</span>
              <input type="checkbox" bind:checked={showNames} />
            </label>
            <label
              class="row"
              title={fingeringOk
                ? "Finger numbers over the notes (1 = thumb)"
                : "No fingering for this one yet"}
            >
              <span>fingering</span>
              <input
                type="checkbox"
                bind:checked={showFingers}
                disabled={!fingeringOk}
              />
            </label>
            <div class="row midi">
              <span>midi</span>
              {#if midiState === "on" && midiNames.length}
                <span class="midi-on" title={midiNames.join(", ")}
                  >● {midiNames[0]}{midiNames.length > 1
                    ? ` +${midiNames.length - 1}`
                    : ""}</span
                >
              {:else if midiState === "on"}
                <span>no keyboard found</span>
              {:else if midiState === "unsupported"}
                <span>not in this browser</span>
              {:else}
                <button type="button" class="chip" on:click={connectMidi}
                  >{midiState === "denied" ? "blocked — retry" : "connect"}</button
                >
              {/if}
            </div>
            {#if midiState === "on" && midiNames.length}
              <label
                class="row"
                title="Play the keyboard's notes through the piano sound here"
              >
                <span>keyboard sound</span>
                <input type="checkbox" bind:checked={monitor} />
              </label>
              <div
                class="row"
                title="Start / Stop buttons work as they are. If a button does nothing, click its name here, then press it on the keyboard."
              >
                <span>buttons</span>
                <span class="learn">
                  {#each TRANSPORT as action}
                    <button
                      type="button"
                      class="chip"
                      class:on={!!midiButtons[action] && learning !== action}
                      class:learning={learning === action}
                      title={learning === action
                        ? "Press the button on your keyboard (click to cancel)"
                        : midiButtons[action]
                          ? `Set — click to set ${action} again`
                          : `Click, then press your keyboard's ${action} button`}
                      on:click={() => learnButton(action)}
                      >{learning === action ? "press…" : action}</button
                    >
                  {/each}
                  {#if Object.keys(midiButtons).length}
                    <button
                      type="button"
                      class="chip close"
                      title="Forget the buttons set here"
                      on:click={forgetButtons}>×</button
                    >
                  {/if}
                </span>
              </div>
            {/if}
          </div>
        {/if}
      </div>
      <div class="menu-wrap" bind:this={tipsEl}>
        <button
          type="button"
          class="obtn help"
          class:on={tipsOpen}
          aria-label="Tips"
          title="Tips"
          aria-haspopup="dialog"
          aria-expanded={tipsOpen}
          on:click={() => (tipsOpen ? closeTips() : (tipsOpen = true))}>?</button
        >
        {#if tipsOpen}
          <div class="menu tips" role="dialog" aria-label="Tips">
            <div class="tips-head">
              <span>tips</span>
              <button
                type="button"
                class="tips-close"
                aria-label="Close tips"
                on:click={closeTips}>×</button
              >
            </div>
            <ul>
              {#each tips as tip}
                <li>
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    {#each tip.icon as d}<path {d} />{/each}
                  </svg>
                  <span>{tip.text}</span>
                </li>
              {/each}
            </ul>
          </div>
        {/if}
      </div>
    </div>
  </div>

  {#if selectedKey && selectedScale}
    <p class="stats" aria-live="polite">
      {#if isPlaying}
        listening · {passLabel} · {listenTempo} bpm{#if loopOn} · pass {pass + 1}{/if}
      {:else if practiceOn}
        {#if isCountdown}count-in…{:else}pass {passesDone + 1} · {passLabel}{/if}
        {#if inputSeen && passStats.hit + passStats.miss + passStats.wrong > 0}
          · <b>{passStats.hit}</b> right{#if passStats.miss}, <b class="bad">{passStats.miss}</b>
            {waitOn ? "with a slip" : "missed"}{/if}{#if passStats.wrong}, <b class="bad">{passStats.wrong}</b>
            wrong{/if}
        {/if}
        {#if lastPass}
          · last pass <b>{lastPass.hit}/{lastPass.total}</b>{#if !waitOn && lastPass.hit}
            , {Math.abs(Math.round(lastPass.avg))} ms {lastPass.avg >= 0 ? "late" : "early"} on average{/if}
        {/if}
        {#if cleanStreak > 0}· <b>{cleanStreak}</b> clean in a row{/if}
        {#if !inputSeen && !isCountdown}
          · tap <kbd>F</kbd> (left) and <kbd>J</kbd> (right) in time, or play your MIDI keyboard, to be scored
        {/if}
      {:else if inputMode === "wait"}
        wait mode: the cursor moves when you play the note{midiState === "on" && midiNames.length
          ? ""
          : " — connect a MIDI keyboard, or press F (left) / J (right) as you play"}
      {:else}
        {wholePiece ? "the whole piece" : sectionFrom === sectionTo ? `bar ${sectionFrom}` : `bars ${sectionFrom}–${sectionTo}`} · press <kbd>?</kbd> above for tips
      {/if}
    </p>
  {/if}

  {#if !selectedKey || !selectedScale}
    <p class="no-selection">Select a key and scale to view drill notation</p>
  {:else}
    <dl class="about">
      {#if isSong}
        <div>
          <dt>piece</dt>
          <dd>
            <span class="strong">{selectedDrill.name}</span>
            <span class="dim">— {selectedDrill.composer}</span>
          </dd>
        </div>
        <div>
          <dt>level</dt>
          <dd>
            <span class="level">{selectedDrill.level}</span>
            {selectedDrill.description}
          </dd>
        </div>
        <div>
          <dt>tempo</dt>
          <dd>
            {selectedDrill.meter} at {selectedDrill.bpm} bpm ({songBeatName} beat);
            the metronome is set to match.
          </dd>
        </div>
        <div>
          <dt>covers</dt>
          <dd>
            {#if selectedDrill.complete}The complete piece.{:else}{selectedDrill.covers}{/if}
          </dd>
        </div>
        <div>
          <dt>key</dt>
          <dd>
            Written in {selectedDrill.tonic}
            {selectedDrill.mode}{#if songTranspose !== 0}, shown here moved to
              {selectedKey} (select {selectedDrill.tonic} for the original key){/if}.
            Songs follow the key only, not the selected scale.
          </dd>
        </div>
      {:else if selectedDrill?.type === "chord-progression"}
        <div>
          <dt>progression</dt>
          <dd class="strong">{selectedDrill.numerals?.join(" – ") || ""}</dd>
        </div>
        <div>
          <dt>chords</dt>
          <dd class="strong">{patternPreview}</dd>
        </div>
        <div>
          <dt>about</dt>
          <dd>
            {#if selectedDrill.description}{selectedDrill.description}{/if}
            Chord progressions follow the key only, not the selected scale.
          </dd>
        </div>
      {:else}
        <div>
          <dt>pattern</dt>
          <dd>
            <span class="strong">{patternPreview}</span>
            <span class="dim">in {selectedKey} {selectedScale.name}</span>
          </dd>
        </div>
        {#if categoryInfo}
          <div>
            <dt>about</dt>
            <dd class="dim">{categoryInfo.description}</dd>
          </div>
        {/if}
      {/if}
    </dl>

    <div
      class="notation-wrapper hands-{hands}"
      class:dragging
      bind:this={wrapperEl}
    >
      {#if !wholePiece && selPos}
        <div
          class="selbar"
          style="left: {selPos.x}px; top: {selPos.y}px;"
          role="group"
          aria-label="Selected bars"
          on:pointerdown|stopPropagation
        >
          <span class="selbar-label"
            >{sectionFrom === sectionTo
              ? `bar ${sectionFrom}`
              : `bars ${sectionFrom}–${sectionTo}`}</span
          >
          <button
            type="button"
            class="chip"
            class:on={loopOn}
            aria-pressed={loopOn}
            title="Listen repeats these bars until stopped (Practice always repeats)"
            on:click={() => (loopOn = !loopOn)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 2l4 4-4 4" /><path d="M3 11v-1a4 4 0 0 1 4-4h14" /><path d="M7 22l-4-4 4-4" /><path d="M21 13v1a4 4 0 0 1-4 4H3" /></svg>loop</button
          >
          {#if sectionTo > sectionFrom}
            <button
              type="button"
              class="chip"
              class:on={build === "forward"}
              aria-pressed={build === "forward"}
              title="Bar by bar from the start: play the first bar, then add the next one after each pass"
              on:click={() => (build = build === "forward" ? "off" : "forward")}
              >bar by bar<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14" /><path d="M13 6l6 6-6 6" /></svg></button
            >
            <button
              type="button"
              class="chip"
              class:on={build === "backward"}
              aria-pressed={build === "backward"}
              title="Bar by bar from the end: play the last bar, then add the one before it after each pass"
              on:click={() => (build = build === "backward" ? "off" : "backward")}
              ><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5" /><path d="M11 6l-6 6 6 6" /></svg>bar by bar</button
            >
          {/if}
          <button
            type="button"
            class="chip close"
            aria-label="Clear selection"
            title="Back to the whole piece"
            on:click={selectAll}>×</button
          >
        </div>
      {/if}
      <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
      <div
        bind:this={notationContainer}
        class="notation-display"
        on:click={playClickedNote}
        on:pointerdown={onScoreDown}
        on:dblclick={selectAll}
      ></div>
    </div>
  {/if}
</div>

<style lang="scss">
  .drill-notation {
    min-width: 0;
  }

  // ── Toolbar ──────────────────────────────────────────────────────────
  // Everything in it shares one height, border and type size, so it reads
  // as a single strip. The right-hand group never wraps internally and the
  // pickers shrink before it moves, so the buttons do not jump about.
  .toolbar {
    --h: 32px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px 16px;
    flex-wrap: wrap;
    padding: 8px 10px;
    border: 1px solid var(--border);
    border-radius: 4px;
    background: var(--bg2);
  }
  .pickers {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    flex: 1 1 320px;
  }
  .toolbar-label {
    color: var(--dim);
    font-size: 12.5px;
    margin-right: 2px;
  }
  select {
    height: var(--h);
    padding: 0 10px;
    border: 1px solid var(--border);
    border-radius: 4px;
    background: var(--bg);
    color: var(--fg);
    font-size: 13px;
    cursor: pointer;
    min-width: 0;
    max-width: 100%;
    text-overflow: ellipsis;
    &:hover {
      border-color: var(--dim);
    }
    &:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 1px;
    }
    &:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    option,
    optgroup {
      background: var(--bg2);
      color: var(--fg);
    }
  }
  .drill-select {
    flex: 0 1 300px;
  }
  .transport {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
    max-width: 100%;
    // The metronome strip matches the buttons beside it.
    :global(.metro) {
      height: var(--h);
    }
  }
  // Left / both / right: one segmented control.
  .hands {
    display: flex;
    height: var(--h);
    border: 1px solid var(--border);
    border-radius: 4px;
    overflow: hidden;
  }
  .hand {
    display: grid;
    place-items: center;
    padding: 0 8px;
    border: 0;
    background: transparent;
    color: var(--dim);
    cursor: pointer;
    & + & {
      border-left: 1px solid var(--border);
    }
    svg {
      height: 17px;
      width: auto;
      display: block;
    }
    &:hover {
      color: var(--accent2);
    }
    &.on {
      color: var(--bg);
      background: var(--accent);
    }
    &:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: -2px;
    }
  }
  // ── Options menu ─────────────────────────────────────────────────────
  .menu-wrap {
    position: relative;
  }
  .obtn {
    height: var(--h);
    padding: 0 10px;
    border: 1px solid var(--border);
    border-radius: 4px;
    background: transparent;
    color: var(--dim);
    font-size: 13px;
    cursor: pointer;
    white-space: nowrap;
    &:hover:not(:disabled),
    &.on {
      color: var(--accent2);
      border-color: var(--dim);
    }
    &:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    &:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
  }
  .menu {
    --h: 26px;
    position: absolute;
    right: 0;
    top: calc(100% + 6px);
    z-index: 20;
    width: 280px;
    max-width: calc(100vw - 32px);
    padding: 6px 10px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--bg2);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
    font-size: 12.5px;
    color: var(--fg);
    select {
      height: var(--h);
      padding: 0 6px;
      font-size: 12.5px;
      max-width: 170px;
    }
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 32px;
    cursor: pointer;
    & + .row {
      border-top: 1px solid var(--border);
    }
    &.midi {
      cursor: default;
    }
    input[type="checkbox"] {
      width: 15px;
      height: 15px;
      accent-color: var(--accent);
      cursor: pointer;
      &:disabled {
        cursor: not-allowed;
      }
    }
    &:has(input:disabled) {
      color: var(--dim);
      cursor: not-allowed;
    }
  }
  .obtn.help {
    width: var(--h);
    padding: 0;
    font-weight: 700;
  }
  .tips {
    width: 320px;
    padding: 8px 12px 10px;
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 7px 0;
      line-height: 1.4;
      & + li {
        border-top: 1px solid var(--border);
      }
    }
    svg {
      flex: 0 0 18px;
      width: 18px;
      height: 18px;
      margin-top: 1px;
      color: var(--accent);
    }
  }
  .tips-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    color: var(--dim);
  }
  .tips-close {
    border: 0;
    background: none;
    color: var(--dim);
    font-size: 16px;
    line-height: 1;
    cursor: pointer;
    padding: 2px 4px;
    &:hover {
      color: var(--accent2);
    }
  }
  // ── Selected bars ────────────────────────────────────────────────────
  // Floats over the score, just above the first bar of the selection.
  .selbar {
    --h: 24px;
    position: absolute;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 6px 4px 10px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--bg2);
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);
    font-size: 12.5px;
    white-space: nowrap;
  }
  .selbar-label {
    color: var(--accent2);
    font-weight: 700;
    margin-right: 2px;
  }
  .chip {
    height: var(--h);
    padding: 0 10px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: transparent;
    color: var(--dim);
    font-size: 12.5px;
    cursor: pointer;
    white-space: nowrap;
    // An icon beside the label.
    display: inline-flex;
    align-items: center;
    gap: 5px;
    &:hover:not(:disabled) {
      color: var(--accent2);
      border-color: var(--dim);
    }
    &.on {
      color: var(--bg);
      background: var(--accent);
      border-color: var(--accent);
    }
    &:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    &:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
    svg {
      width: 13px;
      height: 13px;
      flex: none;
    }
    &.close {
      padding: 0 8px;
      font-size: 15px;
      line-height: 1;
    }
  }
  .learn {
    display: inline-flex;
    gap: 4px;
    .chip {
      padding: 0 8px;
    }
    .chip.learning {
      color: var(--accent);
      border-color: var(--accent);
      border-style: dashed;
    }
  }
  .midi-on {
    color: var(--accent2);
    max-width: 16ch;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .stats {
    margin: 8px 2px 0;
    min-height: 1.5em;
    font-size: 12.5px;
    color: var(--dim);
    b {
      color: var(--accent2);
    }
    b.bad {
      color: #e5674f;
    }
    kbd {
      padding: 0 5px;
      border: 1px solid var(--border);
      border-radius: 3px;
      color: var(--fg);
      font-family: inherit;
    }
  }
  .tbtn {
    height: var(--h);
    // Fixed width: swapping the label for "stop" moves nothing.
    width: 112px;
    border: 1px solid var(--border);
    border-radius: 4px;
    background: transparent;
    color: var(--fg);
    font-size: 13px;
    cursor: pointer;
    white-space: nowrap;
    &:hover:not(:disabled) {
      color: var(--accent2);
      background: var(--border);
    }
    &.primary {
      color: var(--bg);
      background: var(--accent);
      border-color: var(--accent);
      font-weight: 700;
      &:hover:not(:disabled) {
        color: var(--bg);
        background: var(--accent2);
        border-color: var(--accent2);
      }
    }
    // Running: an outlined stop button, whichever of the two it is.
    &.stop,
    &.stop:hover:not(:disabled) {
      color: var(--accent2);
      background: transparent;
      border-color: var(--accent2);
      font-weight: 700;
    }
    &:disabled {
      color: var(--dim);
      background: transparent;
      border-color: var(--border);
      font-weight: 400;
      cursor: not-allowed;
    }
    &:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
  }

  // ── About the drill ──────────────────────────────────────────────────
  .about {
    margin: 14px 0 14px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    div {
      display: grid;
      grid-template-columns: 96px 1fr;
      gap: 12px;
    }
    dt {
      color: var(--dim);
      font-size: 12.5px;
      padding-top: 1px;
    }
    dd {
      margin: 0;
      max-width: 88ch;
      text-wrap: pretty;
    }
  }
  .strong {
    color: var(--accent2);
    font-weight: 700;
    word-spacing: 0.25em;
  }
  .dim {
    color: var(--dim);
  }
  .level {
    border: 1px solid var(--border);
    color: var(--accent2);
    border-radius: 4px;
    padding: 0 8px;
    margin-right: 6px;
    font-size: 12px;
  }
  .no-selection {
    color: var(--dim);
    margin: 14px 0;
  }

  @media (max-width: 720px) {
    .about div {
      grid-template-columns: 1fr;
      gap: 0;
    }
    .transport {
      flex-wrap: wrap;
    }
    .tbtn {
      flex: 1 1 100px;
    }
  }

  .notation-wrapper {
    // "Paper" in the theme's foreground colour, ink in its background colour,
    // so the score stays legible in every theme.
    background: var(--fg);
    color: var(--bg);
    border-radius: 4px;
    padding: 1rem;
    overflow-x: auto;
    position: relative;
    // Dragging across the score picks bars rather than selecting text.
    user-select: none;
    -webkit-user-select: none;
    &.dragging {
      cursor: col-resize;
      :global(.sel-band) {
        opacity: 0.22;
      }
    }
  }
  
  // The hand that is sitting out fades back.
  .hands-left :global(.abcjs-v0),
  .hands-right :global(.abcjs-v1) {
    opacity: 0.3;
  }

  .notation-display {
    min-height: 120px;
    
    :global(svg) {
      max-width: 100%;
      height: auto;
    }
    
    :global(.abcjs-note) {
      fill: var(--bg);
      // Click a note to hear it.
      cursor: pointer;
    }
    
    :global(.abcjs-staff) {
      stroke: var(--bg);
    }
    // The band behind the selected bars; stronger while it is being dragged.
    :global(.sel-band) {
      fill: var(--bg);
      opacity: 0.12;
      pointer-events: none;
    }
    // Bars that are not being practised right now.
    :global(.outside) {
      opacity: 0.22;
    }
    // Scored notes: played in time, or not.
    :global(.abcjs-note.hit) {
      fill: #0b7a34;
    }
    :global(.abcjs-note.miss) {
      fill: #c0281c;
    }

    // Note names under each note: small and faint, so they help without
    // getting in the way of reading the score.
    :global(.abcjs-annotation) {
      fill: var(--bg);
      opacity: 0.38;
    }
    // The note being played: a band behind it, and its name at full strength.
    :global(.note-cursor) {
      fill: var(--bg);
      opacity: 0.2;
    }
    :global(.active-note .abcjs-annotation),
    :global(.abcjs-annotation.active-note) {
      opacity: 1;
      font-weight: 700;
    }
  }
</style>

