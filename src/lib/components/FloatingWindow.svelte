<script>
  import { createEventDispatcher, onMount, onDestroy } from "svelte";
  import {
    activePane,
    docks,
    dockInsets,
    loadDockPref,
    saveDockPref,
  } from "$lib/utils/panes.js";

  export let title = "";
  // Stable id: keys the focus state and the remembered dock position.
  export let id = title;
  export let x = 120;
  export let y = 80;
  export let width = 480;
  export let height = 360;
  export let minWidth = 260;
  export let minHeight = 160;
  export let dockable = true;
  // Bindable, so a window can open already filling the screen.
  export let maximized = false;

  const dispatch = createEventDispatcher();

  const EDGES = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];
  const SNAP_PX = 18;
  // The terminal keeps at least this much room beside a docked window.
  const KEEP_W = 240;
  const KEEP_H = 160;

  /** @type {null | "right" | "bottom"} */
  let dock = null;
  let dockSize = 0;
  /** Where a drag would dock the window if released now. */
  let snap = null;
  let busy = false;
  let prevRect = null; // before maximize
  let floatRect = null; // before docking
  let drag = null;

  $: active = $activePane === id;

  function focusSelf() {
    if ($activePane !== id) activePane.set(id);
  }

  function clampDockSize(side, size) {
    if (side === "right")
      return Math.round(
        Math.max(minWidth, Math.min(window.innerWidth - KEEP_W, size)),
      );
    return Math.round(
      Math.max(minHeight, Math.min(window.innerHeight - KEEP_H, size)),
    );
  }

  function publishDock() {
    docks.update((d) => {
      const next = { ...d };
      if (dock) next[id] = { side: dock, size: dockSize };
      else delete next[id];
      return next;
    });
    saveDockPref(id, dock ? { side: dock, size: dockSize } : null);
  }

  /** @param {"right" | "bottom"} side @param {number} [size] */
  function dockTo(side, size) {
    if (!dock) floatRect = { x, y, width, height };
    if (maximized) {
      maximized = false;
      if (prevRect) floatRect = prevRect;
    }
    const pref = loadDockPref(id);
    const fallback =
      side === "right" ? window.innerWidth * 0.42 : window.innerHeight * 0.4;
    dock = side;
    dockSize = clampDockSize(
      side,
      size ?? (pref?.side === side ? pref.size : fallback),
    );
    publishDock();
  }

  function undock() {
    if (!dock) return;
    dock = null;
    if (floatRect) ({ x, y, width, height } = floatRect);
    publishDock();
  }

  /** @param {"right" | "bottom"} side */
  function toggleDock(side) {
    if (dock === side) undock();
    else dockTo(side);
  }

  function toggleMaximize() {
    if (maximized) {
      maximized = false;
      if (prevRect) ({ x, y, width, height } = prevRect);
    } else {
      if (dock) undock();
      prevRect = { x, y, width, height };
      maximized = true;
    }
  }

  function begin(e, kind, edge = "") {
    if (e.button !== 0) return;
    e.stopPropagation();
    focusSelf();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag = {
      kind,
      edge,
      sx: e.clientX,
      sy: e.clientY,
      x,
      y,
      width,
      height,
      dockSize,
      moved: false,
    };
    busy = true;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }

  function startDrag(e) {
    if (maximized) return;
    begin(e, "move");
  }

  function startResize(e, edge) {
    if (maximized) return;
    begin(e, "resize", edge);
  }

  function onMove(e) {
    if (!drag) return;
    const dx = e.clientX - drag.sx;
    const dy = e.clientY - drag.sy;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    drag.moved = true;
    if (drag.kind === "move") moveTo(e, dx, dy);
    else resizeBy(dx, dy);
  }

  function moveTo(e, dx, dy) {
    if (dock) {
      // Pulling a docked window by its title bar floats it again, keeping
      // the grab point under the pointer.
      const left = dock === "right" ? window.innerWidth - dockSize : 0;
      const span =
        dock === "right" ? dockSize : window.innerWidth - $dockInsets.right;
      const frac = Math.min(1, Math.max(0, (drag.sx - left) / span));
      undock();
      x = Math.round(e.clientX - frac * width);
      y = Math.max(0, e.clientY - 16);
      drag = { ...drag, sx: e.clientX, sy: e.clientY, x, y };
      return;
    }
    const maxX = Math.max(0, window.innerWidth - 60);
    const maxY = Math.max(0, window.innerHeight - 40);
    x = Math.min(maxX, Math.max(-width + 60, drag.x + dx));
    y = Math.min(maxY, Math.max(0, drag.y + dy));
    if (!dockable) return;
    if (e.clientX >= window.innerWidth - SNAP_PX) snap = "right";
    else if (e.clientY >= window.innerHeight - SNAP_PX) snap = "bottom";
    else snap = null;
  }

  function resizeBy(dx, dy) {
    const { edge } = drag;
    if (dock) {
      dockSize = clampDockSize(
        dock,
        dock === "right" ? drag.dockSize - dx : drag.dockSize - dy,
      );
      return;
    }
    if (edge.includes("e"))
      width = Math.max(
        minWidth,
        Math.min(window.innerWidth - drag.x - 4, drag.width + dx),
      );
    if (edge.includes("s"))
      height = Math.max(
        minHeight,
        Math.min(window.innerHeight - drag.y - 4, drag.height + dy),
      );
    if (edge.includes("w")) {
      const w = Math.max(
        minWidth,
        Math.min(drag.x + drag.width, drag.width - dx),
      );
      x = drag.x + drag.width - w;
      width = w;
    }
    if (edge.includes("n")) {
      const h = Math.max(
        minHeight,
        Math.min(drag.y + drag.height, drag.height - dy),
      );
      y = drag.y + drag.height - h;
      height = h;
    }
  }

  function end() {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", end);
    if (drag?.kind === "move" && snap) {
      // Undocking later returns the window to where it was picked up.
      const rect = { x: drag.x, y: drag.y, width, height };
      dockTo(snap);
      floatRect = rect;
    } else if (drag?.kind === "resize" && dock) {
      publishDock();
    }
    snap = null;
    drag = null;
    busy = false;
  }

  function onViewportResize() {
    if (dock) {
      const s = clampDockSize(dock, dockSize);
      if (s !== dockSize) {
        dockSize = s;
        publishDock();
      }
    }
  }

  onMount(() => {
    activePane.set(id);
    const pref = dockable ? loadDockPref(id) : null;
    if (pref && !maximized && window.innerWidth >= 720)
      dockTo(pref.side, pref.size);
  });

  onDestroy(() => {
    if (typeof window === "undefined") return;
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", end);
    docks.update((d) => {
      if (!(id in d)) return d;
      const next = { ...d };
      delete next[id];
      return next;
    });
    activePane.update((a) => (a === id ? "term" : a));
  });

  /** Outline of where the window lands if dropped on an edge now. */
  function snapStyle(side) {
    const pref = loadDockPref(id);
    const size = clampDockSize(
      side,
      pref?.side === side
        ? pref.size
        : side === "right"
          ? window.innerWidth * 0.42
          : window.innerHeight * 0.4,
    );
    return side === "right"
      ? `right:0; top:0; height:100%; width:${size}px;`
      : `left:0; bottom:0; width:calc(100% - ${$dockInsets.right}px); height:${size}px;`;
  }

  $: style = maximized
    ? "left:0; top:0; width:100%; height:100%;"
    : dock === "right"
      ? `right:0; top:0; width:${dockSize}px; height:100%;`
      : dock === "bottom"
        ? `left:0; bottom:0; width:calc(100% - ${$dockInsets.right}px); height:${dockSize}px;`
        : `left:${x}px; top:${y}px; width:${width}px; height:${height}px;`;
</script>

<svelte:window on:resize={onViewportResize} />

{#if snap}
  <div
    class="fwin-snap"
    style={snapStyle(snap)}
  ></div>
{/if}

<div
  class="fwin"
  class:maximized
  class:active
  class:busy
  class:docked={!!dock}
  class:dock-right={dock === "right"}
  class:dock-bottom={dock === "bottom"}
  {style}
  on:pointerdown|stopPropagation={focusSelf}
  on:focusin={focusSelf}
  on:contextmenu|stopPropagation
  role="dialog"
  aria-label={title}
>
  <div
    class="fwin-titlebar"
    on:pointerdown={startDrag}
    on:dblclick={toggleMaximize}
  >
    <span class="fwin-title">{title}</span>
    <span class="fwin-actions">
      {#if dockable}
        {#each ["right", "bottom"] as side}
          <button
            class="fwin-btn"
            on:pointerdown|stopPropagation
            on:click={() => toggleDock(side)}
            aria-label={dock === side ? "Float window" : `Dock to the ${side}`}
            title={dock === side ? "Float" : `Dock ${side}`}
          >
            {#if dock === side}
              <!-- floating: a small window lifted off the frame -->
              <svg viewBox="0 0 14 12" aria-hidden="true"
                ><path d="M3 3.5V2.25c0-.83.67-1.5 1.5-1.5h7.25c.83 0 1.5.67 1.5 1.5v5.5c0 .83-.67 1.5-1.5 1.5H10.5" /><rect
                  class="fill solid"
                  x="0.75"
                  y="4"
                  width="9"
                  height="7.25"
                  rx="1.2"
                /></svg
              >
            {:else if side === "right"}
              <svg viewBox="0 0 14 12" aria-hidden="true"
                ><rect x="0.75" y="0.75" width="12.5" height="10.5" rx="1.5" /><rect
                  class="fill"
                  x="8"
                  y="0.75"
                  width="5.25"
                  height="10.5"
                /></svg
              >
            {:else}
              <svg viewBox="0 0 14 12" aria-hidden="true"
                ><rect x="0.75" y="0.75" width="12.5" height="10.5" rx="1.5" /><rect
                  class="fill"
                  x="0.75"
                  y="6.5"
                  width="12.5"
                  height="4.75"
                /></svg
              >
            {/if}
          </button>
        {/each}
      {/if}
      <button
        class="fwin-btn"
        on:pointerdown|stopPropagation
        on:click={toggleMaximize}
        aria-label={maximized ? "Restore" : "Maximize"}
        title={maximized ? "Restore" : "Maximize"}
      >
        {#if maximized}
          <!-- restore: two stacked windows -->
          <svg viewBox="0 0 14 12" aria-hidden="true"
            ><path d="M4 3V2.25c0-.83.67-1.5 1.5-1.5h6.25c.83 0 1.5.67 1.5 1.5v4.5c0 .83-.67 1.5-1.5 1.5H11" /><rect
              x="0.75"
              y="3.75"
              width="9.5"
              height="7.5"
              rx="1.2"
            /><path class="bar" d="M0.75 6h9.5" /></svg
          >
        {:else}
          <!-- maximize: a whole window, title bar on top -->
          <svg viewBox="0 0 14 12" aria-hidden="true"
            ><rect x="0.75" y="0.75" width="12.5" height="10.5" rx="1.5" /><path
              class="bar"
              d="M0.75 3.5h12.5"
            /></svg
          >
        {/if}
      </button>
      <button
        class="fwin-btn fwin-close"
        on:pointerdown|stopPropagation
        on:click={() => dispatch("close")}
        aria-label="Close"
        title="Close"
      >
        <svg viewBox="0 0 14 12" aria-hidden="true"
          ><path d="M3.5 2.5l7 7M10.5 2.5l-7 7" /></svg
        >
      </button>
    </span>
  </div>
  <div class="fwin-body">
    <slot />
  </div>
  {#if dock === "right"}
    <div class="fwin-edge e-w" on:pointerdown={(e) => startResize(e, "w")}></div>
  {:else if dock === "bottom"}
    <div class="fwin-edge e-n" on:pointerdown={(e) => startResize(e, "n")}></div>
  {:else if !maximized}
    {#each EDGES as edge}
      <div
        class="fwin-edge e-{edge}"
        on:pointerdown={(e) => startResize(e, edge)}
      ></div>
    {/each}
  {/if}
</div>

<style lang="scss">
  .fwin {
    position: absolute;
    z-index: 70;
    display: flex;
    flex-direction: column;
    background: var(--bg2, #141417);
    border: 1px solid var(--border, #26262b);
    border-radius: 8px;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.6);
    overflow: hidden;
    max-width: 100vw;
    max-height: 100vh;
    box-sizing: border-box;
    transition: border-color 0.15s ease;
  }
  .fwin.active {
    z-index: 72;
    border-color: color-mix(in srgb, var(--accent, #6cb6ff) 45%, var(--border, #26262b));
  }
  .fwin.busy {
    user-select: none;
  }
  // Iframes swallow pointer events mid-drag otherwise.
  .fwin.busy .fwin-body {
    pointer-events: none;
  }
  .fwin.maximized,
  .fwin.docked {
    border-radius: 0;
    box-shadow: none;
  }
  .fwin.dock-right {
    border-width: 0 0 0 1px;
  }
  .fwin.dock-bottom {
    border-width: 1px 0 0 0;
  }

  .fwin-titlebar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 8px 6px 12px;
    background: var(--bg, #0b0b0d);
    border-bottom: 1px solid var(--border, #26262b);
    cursor: grab;
    user-select: none;
    touch-action: none;
    font-size: 12.5px;
    color: var(--dim, #7d7d86);
    flex-shrink: 0;
  }
  .fwin-titlebar:active {
    cursor: grabbing;
  }
  .fwin-title {
    color: var(--dim, #7d7d86);
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    transition: color 0.15s ease;
  }
  .fwin.active .fwin-title {
    color: var(--fg, #ececef);
  }
  .fwin-actions {
    display: flex;
    align-items: center;
    gap: 2px;
    flex-shrink: 0;
  }
  .fwin-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 24px;
    height: 22px;
    background: transparent;
    border: none;
    border-radius: 4px;
    color: var(--dim, #7d7d86);
    font-size: 13px;
    line-height: 1;
    cursor: pointer;
    padding: 0 5px;
    font-family: inherit;
  }
  .fwin-btn svg {
    width: 14px;
    height: 12px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.2;
  }
  .fwin-btn svg .fill {
    fill: currentColor;
    stroke: none;
    opacity: 0.55;
  }
  .fwin-btn svg .bar {
    stroke-width: 1.6;
  }
  .fwin-close svg {
    stroke-width: 1.5;
    stroke-linecap: round;
  }
  .fwin-close:hover {
    color: #ff6b6b;
  }
  .fwin-btn:hover {
    color: var(--accent2, #ffffff);
    background: color-mix(in srgb, var(--fg, #ececef) 8%, transparent);
  }
  .fwin-btn svg .fill.solid {
    opacity: 1;
    fill: var(--bg, #0b0b0d);
    stroke: currentColor;
    stroke-width: 1.2;
  }

  .fwin-body {
    flex: 1;
    overflow: auto;
    position: relative;
    transition: filter 0.15s ease;
  }
  .fwin:not(.active) .fwin-body {
    filter: brightness(0.82);
  }

  // Resize handles: thin strips on each side, squares on the corners.
  .fwin-edge {
    position: absolute;
    z-index: 2;
    touch-action: none;
  }
  .e-n,
  .e-s {
    left: 10px;
    right: 10px;
    height: 6px;
    cursor: ns-resize;
  }
  .e-n {
    top: 0;
  }
  .e-s {
    bottom: 0;
  }
  .e-e,
  .e-w {
    top: 10px;
    bottom: 10px;
    width: 6px;
    cursor: ew-resize;
  }
  .e-e {
    right: 0;
  }
  .e-w {
    left: 0;
  }
  .e-ne,
  .e-nw,
  .e-se,
  .e-sw {
    width: 12px;
    height: 12px;
  }
  .e-ne {
    top: 0;
    right: 0;
    cursor: nesw-resize;
  }
  .e-sw {
    bottom: 0;
    left: 0;
    cursor: nesw-resize;
  }
  .e-nw {
    top: 0;
    left: 0;
    cursor: nwse-resize;
  }
  .e-se {
    bottom: 0;
    right: 0;
    cursor: nwse-resize;
  }
  // Docked windows resize from their one inner edge, full length.
  .fwin.docked .e-w {
    top: 0;
    bottom: 0;
  }
  .fwin.docked .e-n {
    left: 0;
    right: 0;
  }
  .fwin.docked .fwin-edge:hover,
  .fwin.busy.docked .fwin-edge {
    background: color-mix(in srgb, var(--accent, #6cb6ff) 35%, transparent);
  }

  .fwin-snap {
    position: absolute;
    z-index: 69;
    background: color-mix(in srgb, var(--accent, #6cb6ff) 12%, transparent);
    border: 1px dashed color-mix(in srgb, var(--accent, #6cb6ff) 60%, transparent);
    box-sizing: border-box;
    pointer-events: none;
  }
</style>
