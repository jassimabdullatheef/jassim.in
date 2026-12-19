<script>
  import { onMount, onDestroy, createEventDispatcher } from "svelte";
  import { getDrillsByCategory, drillToAbc, patternToAbc, formatNoteNames, getDrillPattern, getDrillNotesForBothHands, getDrillTimeline, getSongHands, songShift, categories } from "./drills";
  import { pianoSampler } from "./PianoSampler.js";
  
  const dispatch = createEventDispatcher();
  
  /** @type {string | null} */
  export let selectedKey = null;
  /** @type {{ name: string; alternateNames: string[]; intervals: string[]; description: string } | null} */
  export let selectedScale = null;
  export let bpm = 120;
  export let timeSignature = { numerator: 4, denominator: 4 };
  export let speedProgression = {
    enabled: true,
    startBpm: 60,
    finalBpm: 200,
    increment: 10,
    barsPerSpeed: 4,
    endBehavior: "continue",
  };
  export let soundType = "tick";
  
  // True while the drill tab is the one on screen.
  export let visible = true;

  // Props for metronome integration
  export let isPracticing = false;
  export let isCountdown = false;
  
  /** @type {AudioContext | null} */
  let audioContext = null;
  
  // Calculate the playback BPM: use startBpm if progressive, otherwise fixed bpm
  $: playbackBpm = speedProgression.enabled ? speedProgression.startBpm : bpm;
  
  let selectedCategory = 'basic-exercises';
  
  /** @type {any[]} */
  $: drills = getDrillsByCategory(selectedCategory);
  
  /** @type {any} */
  let selectedDrill = getDrillsByCategory('basic-exercises')[0] || null;
  
  // Reset selected drill when category changes and notify parent
  $: if (selectedCategory && drills.length > 0) {
    // Check if current drill is still in the category
    const drillStillExists = drills.some(d => d.id === selectedDrill?.id);
    if (!drillStillExists) {
      selectedDrill = drills[0];
    }
  }
  $: practiceOn = isPracticing || isCountdown;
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
    ? ({ 2: "eighth note", 4: "quarter note", 6: "dotted quarter" })[
        selectedDrill.beat
      ] ?? "beat"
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
  
  // Playback state
  let isPlaying = false;
  let currentNoteIndex = 0;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let playbackTimeoutId = null;
  let samplerLoaded = false;
  let currentBeat = 0; // Track current beat for metronome (0-indexed within bar)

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

  /** Mark the active note in both hands and move the cursor band onto it. */
  function showActive(/** @type {number} */ index, /** @type {number} */ left) {
    if (!notationContainer) return;
    notationContainer
      .querySelectorAll(".active-note")
      .forEach((el) => el.classList.remove("active-note"));
    const els =
      index < 0
        ? []
        : [noteEls[0]?.[index], noteEls[1]?.[left]].filter(Boolean);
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
    // note still being held from earlier does not stretch it sideways.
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
  $: showActive(activeIndex, activeLeft);

  /** @param {number} rh @param {number} [lh] */
  function setActive(rh, lh = rh) {
    activeIndex = rh;
    activeLeft = lh;
  }

  function currentTimeline() {
    if (!selectedDrill || !selectedKey || !selectedScale)
      return { steps: [], totalBeats: 0 };
    return getDrillTimeline(selectedDrill, selectedKey, selectedScale.intervals, {
      octave: 4,
      barsToShow: showFullExercise ? undefined : barsToShow,
    });
  }

  // Practice: the metronome reports each beat; step through the notes that
  // fall inside it so the cursor keeps time with the click.
  let practiceBeats = 0;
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
    if (isPlaying) return; // Listen has the cursor
    const { steps, totalBeats } = currentTimeline();
    const beats = Math.max(1, Math.ceil(totalBeats));
    if (!steps.length) return;
    if (beat.first) practiceBeats = 0;
    const k = practiceBeats % beats;
    if (k === 0) setActive(-1);
    const beatMs = 60000 / beat.bpm;
    // Every note that starts inside this beat, at its place in the beat.
    for (const step of steps) {
      if (step.t < k || step.t >= k + 1) continue;
      const go = () => setActive(step.rh ?? activeIndex, step.lh ?? activeLeft);
      if (step.t === k) go();
      else practiceTimers.push(setTimeout(go, (step.t - k) * beatMs));
    }
    practiceBeats++;
  }

  // Practice stopped: put the cursor away.
  $: if (!isPracticing) {
    clearPractice();
    practiceBeats = 0;
    if (!isPlaying) setActive(-1);
  }
  
  onMount(async () => {
    // Dynamically import abcjs (it's a browser-only library)
    const abcModule = await import('abcjs');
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
  });
  
  onDestroy(() => {
    stopPlayback();
    clearPractice();
  });
  
  /**
   * Get notes for playback based on current view settings (both hands)
   * @returns {{ rightHand: Array, leftHand: Array }}
   */
  function getPlaybackNotes() {
    if (!selectedDrill || !selectedKey || !selectedScale) return { rightHand: [], leftHand: [] };
    
    // Pass barsToShow to get proper ascending + descending pattern when limited
    const options = { 
      octave: 4,
      barsToShow: showFullExercise ? undefined : barsToShow
    };
    
    return getDrillNotesForBothHands(selectedDrill, selectedKey, selectedScale.intervals, options);
  }
  
  /**
   * Calculate the interval between notes based on BPM and note duration
   * @param {number} duration - note duration (4=quarter, 8=eighth, etc.)
   */
  function calculateNoteInterval(duration) {
    // BPM is beats per minute where 1 beat = 1 quarter note
    // interval = (60000ms / BPM) * (4 / duration)
    // For eighth notes (duration=8): interval = (60000/BPM) * 0.5
    const quarterNoteMs = 60000 / playbackBpm;
    return quarterNoteMs * (4 / duration);
  }
  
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
  
  /**
   * Start playing the drill
   */
  /** @type {ReturnType<typeof setTimeout>[]} */
  let songTimers = [];

  // Songs: each hand has its own rhythm, so play from the timeline rather
  // than stepping both hands together.
  function playSong() {
    const { rightHand, leftHand } = getSongHands(selectedDrill, selectedKey);
    const { steps, totalBeats } = currentTimeline();
    const beatMs = 60000 / playbackBpm;
    const unitMs = beatMs / (selectedDrill.beat || 4);
    isPlaying = true;
    setActive(-1);
    for (const step of steps) {
      songTimers.push(
        setTimeout(() => {
          setActive(step.rh ?? activeIndex, step.lh ?? activeLeft);
          for (const e of [rightHand[step.rh ?? -1], leftHand[step.lh ?? -1]]) {
            if (!e || e.rest) continue;
            pianoSampler.playChord(
              e.notes.map((n) => ({ note: n.name, octave: n.octave })),
              0.7,
              ((e.units * unitMs) / 1000) * 0.95,
            );
          }
        }, step.t * beatMs),
      );
    }
    songTimers.push(setTimeout(stopPlayback, totalBeats * beatMs + 150));
  }

  function startPlayback() {
    if (!samplerLoaded || isPlaying) return;
    if (selectedDrill?.type === "song") {
      playSong();
      return;
    }
    
    const { rightHand, leftHand } = getPlaybackNotes();
    if (rightHand.length === 0) return;
    
    // Initialize audio context for metronome
    initAudioContext();
    
    isPlaying = true;
    currentNoteIndex = 0;
    currentBeat = 0;
    
    playNextNote(rightHand, leftHand);
  }
  
  /**
   * Play the next note in sequence (both hands simultaneously)
   * @param {Array} rightHand - Right hand notes
   * @param {Array} leftHand - Left hand notes
   */
  function playNextNote(rightHand, leftHand) {
    if (!isPlaying || currentNoteIndex >= rightHand.length) {
      stopPlayback();
      return;
    }
    
    const rhNote = rightHand[currentNoteIndex];
    const lhNote = leftHand[currentNoteIndex];
    setActive(currentNoteIndex);
    const duration = rhNote.duration || selectedDrill.duration || 8;
    const intervalMs = calculateNoteInterval(duration);
    
    // Calculate how many notes per beat (8th notes = 2 per beat, 16th = 4 per beat, quarter = 1)
    const notesPerBeat = duration / 4;
    
    // Play metronome click on beat boundaries (every notesPerBeat notes)
    if (currentNoteIndex % notesPerBeat === 0) {
      // Determine if this is beat 1 of the bar (accented)
      const beatsPerBar = timeSignature.numerator;
      const isAccent = currentBeat % beatsPerBar === 0;
      playMetronomeBeat(isAccent);
      currentBeat++;
    }
    
    // Play the note (with a short duration so notes don't overlap)
    const noteDurationSec = (intervalMs / 1000) * 0.9; // 90% of interval
    
    // Build a chord with both hands
    const chordNotes = [];
    
    // Add right hand note(s)
    if (rhNote.notes) {
      // It's already a chord
      rhNote.notes.forEach((n) => chordNotes.push({ note: n.name, octave: n.octave }));
    } else {
      chordNotes.push({ note: rhNote.name, octave: rhNote.octave });
    }
    
    // Add left hand note(s)
    if (lhNote) {
      if (lhNote.notes) {
        lhNote.notes.forEach((n) => chordNotes.push({ note: n.name, octave: n.octave }));
      } else {
        chordNotes.push({ note: lhNote.name, octave: lhNote.octave });
      }
    }
    
    // Play all notes together as a chord
    pianoSampler.playChord(chordNotes, 0.7, noteDurationSec);
    
    currentNoteIndex++;
    
    // Schedule next note
    playbackTimeoutId = setTimeout(() => {
      playNextNote(rightHand, leftHand);
    }, intervalMs);
  }
  
  /**
   * Stop playback
   */
  function stopPlayback() {
    isPlaying = false;
    currentNoteIndex = 0;
    currentBeat = 0;
    setActive(-1);
    songTimers.forEach(clearTimeout);
    songTimers = [];
    
    if (playbackTimeoutId) {
      clearTimeout(playbackTimeoutId);
      playbackTimeoutId = null;
    }
    
    pianoSampler.stopAll();
  }
  
  /**
   * Toggle playback
   */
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
      const abc = drillToAbc(
        selectedDrill, 
        selectedKey, 
        selectedScale.intervals,
        { 
          octave: 4, 
          showFullExercise,
          barsToShow 
        }
      );
      
      abcjs.renderAbc(notationContainer, abc, {
        responsive: 'resize',
        add_classes: true,
        staffwidth: 800,
        wrap: {
          minSpacing: 1.5,
          maxSpacing: 2.5,
          preferredMeasuresPerLine: 4
        }
      });
      // A fresh score: find its notes again and restore the cursor.
      collectNoteEls();
      showActive(activeIndex, activeLeft);
    } catch (error) {
      console.error('Error rendering notation:', error);
    }
  }
  
  // Re-render when dependencies change
  $: if (abcjs && selectedDrill && selectedKey && selectedScale) {
    renderNotation();
  }
  
  $: if (abcjs && (showFullExercise !== undefined || barsToShow)) {
    renderNotation();
  }

  // The score is laid out against its container's width, which is zero while
  // the tab is hidden — draw it again when the tab comes into view.
  $: if (abcjs && visible) {
    renderNotation();
  }

  // Leaving the tab stops the demo playback.
  $: if (!visible && isPlaying) {
    stopPlayback();
  }
  
  // Get preview text
  $: patternPreview = (() => {
    if (!selectedDrill || !selectedKey || !selectedScale) return '';
    
    if (selectedDrill.type === 'song') return '';
    const pattern = getDrillPattern(selectedDrill, selectedKey, selectedScale.intervals);
    
    // Chord progressions have a different structure
    if (selectedDrill.type === 'chord-progression') {
      return pattern.map(chord => {
        const noteNames = chord.notes.map(n => n.name).join('');
        return noteNames;
      }).join(' → ');
    }
    
    return formatNoteNames(pattern);
  })();
  
  // Stop playback when drill, key, or scale ACTUALLY changes (not just on re-renders)
  // Use a derived value to detect changes
  $: playbackKey = `${selectedDrill?.name}-${selectedKey}-${selectedScale?.name}`;
  
  let lastPlaybackKey = '';
  $: if (playbackKey !== lastPlaybackKey) {
    // Only stop if we were actually playing and something changed
    if (lastPlaybackKey !== '' && isPlaying) {
      stopPlayback();
    }
    lastPlaybackKey = playbackKey;
  }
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
      <slot name="metronome" />
      <button
        type="button"
        class="tbtn"
        class:stop={isPlaying}
        disabled={!samplerLoaded || !selectedKey || !selectedScale || practiceOn}
        title={practiceOn
          ? "Stop practising to listen"
          : "Hear the drill played at the metronome tempo"}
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
          : "Start the metronome and follow the notes"}
        on:click={() => dispatch("toggle-practice")}
      >
        {practiceOn ? "■ stop" : "▶ practice"}
      </button>
    </div>
  </div>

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

    <div class="notation-wrapper">
      <div bind:this={notationContainer} class="notation-display"></div>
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
  }
  
  .notation-display {
    min-height: 120px;
    
    :global(svg) {
      max-width: 100%;
      height: auto;
    }
    
    :global(.abcjs-note) {
      fill: var(--bg);
    }
    
    :global(.abcjs-staff) {
      stroke: var(--bg);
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

