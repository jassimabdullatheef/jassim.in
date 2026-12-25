<script>
  import { onMount, onDestroy, createEventDispatcher } from "svelte";
  import SettingsIcon from "$lib/icons/settings.svelte";
  
  const dispatch = createEventDispatcher();

  export let bpm = 120;
  export let timeSignature = { numerator: 4, denominator: 4 };
  export let soundType = "tick";
  export let countdown = { enabled: true, bars: 1 }; // bars: 0 (off), 1, or 2
  export let speedProgression = {
    enabled: true,
    startBpm: 60,
    finalBpm: 120,
    increment: 10,
    barsPerSpeed: 4,
    stepOn: "bars",
    endBehavior: "continue",
  };
  // A ramp set to step "after each pass" does not count bars: it moves up
  // only when asked to (stepSpeed), by whatever is tracking the passes.
  $: perPass = speedProgression.enabled && speedProgression.stepOn === "pass";
  $: prog = perPass
    ? { ...speedProgression, barsPerSpeed: Infinity }
    : speedProgression;
  // The tempo to return to once a ramp stops.
  let restBpm = bpm;
  export let showSettingsButton = true;
  export let onSettingsClick = () => {};
  // Lets the page claim the spacebar first (e.g. to stop Listen). Return
  // true to keep the metronome from toggling.
  export let interceptSpace = () => false;

  let isPlaying = false;
  let isCountdown = false;
  
  // Expose toggle function for external control
  export function toggle() {
    toggleMetronome();
  }
  
  // Dispatch state changes
  $: dispatch('state-change', { isPlaying, isCountdown });
  let beatCount = 0;
  let barCount = 0;
  let currentSpeedIndex = 0;
  let isReversing = false;
  let barsUntilNextChange = 0;
  let barsAtCurrentSpeed = 0; // Track bars at current speed for progress
  let countdownBarCount = 0;
  let countdownBeatCount = 0;
  /** @type {number | null} */
  let nextBpm = null;
  /** @type {AudioContext | null} */
  let audioContext = null;
  /** @type {ReturnType<typeof setInterval> | null} */
  let intervalId = null;


  onMount(() => {
    // Initialize AudioContext
    // @ts-ignore - webkitAudioContext is a legacy API
    audioContext = new (window.AudioContext || window.webkitAudioContext)();

    // Add keyboard event listener for spacebar
    /**
     * @param {KeyboardEvent} event
     */
    const handleKeyDown = (event) => {
      // Check if spacebar is pressed and not typing in an input/textarea
      if (
        event.key === " " ||
        event.key === "Spacebar" ||
        event.keyCode === 32
      ) {
        const target = /** @type {HTMLElement} */ (event.target);
        // Don't trigger if user is typing in an input, textarea, or other editable element
        if (
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable
        ) {
          return;
        }
        event.preventDefault();
        if (interceptSpace()) return;
        toggleMetronome();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  });

  onDestroy(() => {
    stopMetronome();
    if (audioContext) {
      audioContext.close();
    }
  });

  /**
   * @param {number} frequency
   * @param {number} duration
   * @param {OscillatorType} type
   */
  function createSound(frequency, duration, type = "sine") {
    if (!audioContext) return;

    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    oscillator.type = type;
    oscillator.frequency.value = frequency;

    // Create envelope for click sound
    const now = audioContext.currentTime;
    gainNode.gain.setValueAtTime(0, now);
    gainNode.gain.linearRampToValueAtTime(0.3, now + 0.001);
    gainNode.gain.exponentialRampToValueAtTime(0.01, now + duration);

    oscillator.start(now);
    oscillator.stop(now + duration);
  }

  function playBeat(isAccent = false) {
    if (!audioContext) return;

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
        // Lower frequency for wood-like sound
        createSound(isAccent ? 200 : 150, 0.08, "sawtooth");
        break;
      default:
        createSound(isAccent ? 800 : 600, 0.05, "sine");
    }
  }

  function calculateSpeedSteps() {
    if (!prog.enabled) return [];

    const steps = [];
    const start = prog.startBpm;
    const end = prog.finalBpm;
    const increment = prog.increment;

    if (start <= end) {
      for (let bpm = start; bpm <= end; bpm += increment) {
        steps.push(bpm);
      }
    } else {
      for (let bpm = start; bpm >= end; bpm -= increment) {
        steps.push(bpm);
      }
    }

    return steps;
  }

  function getCurrentBpm() {
    if (!prog.enabled) {
      return bpm;
    }

    const steps = calculateSpeedSteps();
    if (steps.length === 0) return bpm;

    const index = currentSpeedIndex % steps.length;
    return steps[index];
  }

  function getNextBpm() {
    if (!prog.enabled) {
      return null;
    }

    const steps = calculateSpeedSteps();
    if (steps.length === 0) return null;

    if (isReversing) {
      if (currentSpeedIndex > 0) {
        return steps[currentSpeedIndex - 1];
      } else {
        // At start, reverse direction
        return steps[1] || null;
      }
    } else {
      if (currentSpeedIndex < steps.length - 1) {
        return steps[currentSpeedIndex + 1];
      } else {
        // At end, check behavior
        if (prog.endBehavior === "loop") {
          return steps[0];
        } else if (prog.endBehavior === "reverse") {
          return steps[steps.length - 2] || null;
        }
      }
    }

    return null;
  }

  function updateSpeedProgression() {
    if (!prog.enabled) return;

    const steps = calculateSpeedSteps();
    if (steps.length === 0) return;

    const currentBpmValue = getCurrentBpm();

    if (isPlaying && bpm !== currentBpmValue) {
      // Update BPM and restart interval with new timing
      bpm = currentBpmValue;
      const interval = (60 / bpm) * 1000;

      if (intervalId) {
        clearInterval(intervalId);
      }

      intervalId = setInterval(() => {
        beatCount = (beatCount + 1) % timeSignature.numerator;
        const isAccent = beatCount === 0;
        playBeat(isAccent);
        dispatch("beat", { bpm, first: false });

        // Check if we completed a bar
        if (beatCount === 0) {
          handleBarComplete();
        }
      }, interval);
    } else {
      bpm = currentBpmValue;
    }

    barsUntilNextChange =
      prog.barsPerSpeed -
      (barCount % prog.barsPerSpeed);
    nextBpm = getNextBpm();
  }

  function handleBarComplete() {
    if (!prog.enabled) {
      return;
    }

    barCount++;
    barsUntilNextChange--;
    barsAtCurrentSpeed++;

    if (barsUntilNextChange <= 0) advanceSpeed();
  }

  /** Move the ramp up a step now. Returns the tempo in force afterwards.
   * @returns {number | null} */
  export function stepSpeed() {
    if (!prog.enabled || !isPlaying) return null;
    advanceSpeed();
    return isPlaying ? bpm : null;
  }

  function advanceSpeed() {
    {
      const steps = calculateSpeedSteps();
      if (steps.length === 0) return;

      barsAtCurrentSpeed = 0; // Reset when speed changes

      if (isReversing) {
        if (currentSpeedIndex > 0) {
          currentSpeedIndex--;
        } else {
          // Reached start, switch direction
          isReversing = false;
          currentSpeedIndex = 1;
        }
      } else {
        if (currentSpeedIndex < steps.length - 1) {
          currentSpeedIndex++;
        } else {
          // Reached final speed
          if (prog.endBehavior === "stop") {
            stopMetronome();
            return;
          } else if (prog.endBehavior === "loop") {
            currentSpeedIndex = 0;
            barCount = 0;
            barsAtCurrentSpeed = 0;
          } else if (prog.endBehavior === "reverse") {
            isReversing = true;
            currentSpeedIndex = steps.length - 2;
          }
          // 'continue' behavior: stay at final speed, no change
        }
      }

      updateSpeedProgression();
    }
  }

  function startCountdown() {
    if (!countdown.enabled || countdown.bars <= 0) {
      startMetronome();
      return;
    }

    isCountdown = true;
    countdownBarCount = 0;
    countdownBeatCount = 0;

    // Use starting BPM from progressive settings if enabled, otherwise use regular BPM
    const countdownBpm = prog.enabled
      ? prog.startBpm
      : bpm;
    const interval = (60 / countdownBpm) * 1000; // Convert BPM to milliseconds

    playBeat(true); // Play first beat as accent

    intervalId = setInterval(() => {
      countdownBeatCount = (countdownBeatCount + 1) % timeSignature.numerator;
      const isAccent = countdownBeatCount === 0;
      playBeat(isAccent);

      // Check if we completed a bar
      if (countdownBeatCount === 0) {
        countdownBarCount++;
        if (countdownBarCount >= countdown.bars) {
          // Countdown complete, start actual metronome
          if (intervalId) {
            clearInterval(intervalId);
            intervalId = null;
          }
          isCountdown = false;
          startMetronome();
          return;
        }
      }
    }, interval);
  }

  function startMetronome() {
    if (isPlaying) return;

    if (prog.enabled) {
      restBpm = bpm;
      barCount = 0;
      currentSpeedIndex = 0;
      isReversing = false;
      barsAtCurrentSpeed = 0;
      bpm = prog.startBpm;
      barsUntilNextChange = prog.barsPerSpeed;
      nextBpm = getNextBpm() ?? null;
    } else {
      nextBpm = null;
      barsAtCurrentSpeed = 0;
    }

    isPlaying = true;
    const interval = (60 / bpm) * 1000; // Convert BPM to milliseconds

    beatCount = 0;
    playBeat(true); // Play first beat as accent
    dispatch("beat", { bpm, first: true });

    intervalId = setInterval(() => {
      beatCount = (beatCount + 1) % timeSignature.numerator;
      const isAccent = beatCount === 0;
      playBeat(isAccent);
      dispatch("beat", { bpm, first: false });

      // Check if we completed a bar
      if (beatCount === 0) {
        handleBarComplete();
      }
    }, interval);
  }

  function stopMetronome() {
    const wasPlaying = isPlaying;
    isPlaying = false;
    isCountdown = false;
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
    beatCount = 0;
    barCount = 0;
    barsAtCurrentSpeed = 0;
    countdownBarCount = 0;
    countdownBeatCount = 0;
    if (prog.enabled) {
      if (wasPlaying) bpm = restBpm;
      barsUntilNextChange = prog.barsPerSpeed;
      nextBpm = getNextBpm() ?? null;
    } else {
      nextBpm = null;
    }
  }

  function toggleMetronome() {
    if (isPlaying || isCountdown) {
      stopMetronome();
    } else {
      startCountdown();
    }
  }

  // Update when props change
  $: {
    if (prog.enabled && isPlaying) {
      updateSpeedProgression();
    }
  }
</script>

<div
  class="metro"
  class:playing={isPlaying || isCountdown}
  role="group"
  aria-label="Metronome"
>
  <span class="beats" aria-hidden="true">
    {#each Array(timeSignature.numerator) as _, i}
      <i
        class="dot"
        class:active={(isPlaying && beatCount === i) ||
          (isCountdown && countdownBeatCount === i)}
        class:accent={i === 0}
        class:countdown={isCountdown}
      ></i>
    {/each}
  </span>
  <span class="bpm"
    ><b>{prog.enabled ? getCurrentBpm() : bpm}</b> bpm</span
  >
  <span class="sig">{timeSignature.numerator}/{timeSignature.denominator}</span>
  {#if isCountdown}
    <span class="note">count-in {countdownBarCount + 1}/{countdown.bars}</span>
  {:else if prog.enabled}
    <span class="note" title="Speed ramp">
      {#if nextBpm !== null && barsUntilNextChange > 0 && (!isPlaying || nextBpm !== bpm)}→ {nextBpm} ·
      {/if}{#if perPass}per pass{:else}bar {barsAtCurrentSpeed + 1}/{prog.barsPerSpeed}{/if}
    </span>
  {/if}
  {#if showSettingsButton}
    <button
      type="button"
      class="gear"
      on:click={onSettingsClick}
      aria-label="Metronome settings"
      title="Metronome settings"
    >
      <SettingsIcon />
    </button>
  {/if}
</div>

<style lang="scss">
  // A one-line metronome that sits in the drill header.
  .metro {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    max-width: 100%;
    padding: 0 4px 0 10px;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 4px;
    font-size: 12.5px;
    color: var(--dim);
    white-space: nowrap;
    &.playing {
      border-color: var(--accent);
    }
  }
  .beats {
    display: inline-flex;
    gap: 4px;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    border: 1px solid var(--dim);
    &.accent {
      border-color: var(--accent2);
    }
    &.active {
      background: var(--accent);
      border-color: var(--accent);
    }
    &.active.accent {
      background: var(--accent2);
      border-color: var(--accent2);
    }
    &.active.countdown {
      background: var(--dim);
      border-color: var(--dim);
    }
  }
  .bpm b {
    color: var(--fg);
    font-size: 14px;
  }
  .gear {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border: none;
    border-radius: 4px;
    background: transparent;
    color: var(--dim);
    cursor: pointer;
    :global(svg) {
      width: 15px;
      height: 15px;
    }
    &:hover {
      color: var(--accent2);
      background: var(--border);
    }
    &:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 1px;
    }
  }
</style>
