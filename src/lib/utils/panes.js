// Shared state for the terminal and its floating windows: which pane has
// focus, and which windows are docked to an edge of the screen.
import { writable, derived } from "svelte/store";

/** Id of the focused pane: "term" or a window id. */
export const activePane = writable("term");

/**
 * Docked windows, by id.
 * @type {import("svelte/store").Writable<Record<string, {side: "right" | "bottom", size: number}>>}
 */
export const docks = writable({});

/** Space each edge gives up to docked windows, in px. */
export const dockInsets = derived(docks, ($d) => {
  let right = 0,
    bottom = 0;
  for (const { side, size } of Object.values($d)) {
    if (side === "right") right = Math.max(right, size);
    else bottom = Math.max(bottom, size);
  }
  return { right, bottom };
});

const PREF_KEY = "jsm_docks";

/** Remembered dock for a window id, so a reopened window docks again. */
export function loadDockPref(id) {
  try {
    const all = JSON.parse(localStorage.getItem(PREF_KEY) || "{}");
    return all[id] ?? null;
  } catch (e) {
    return null;
  }
}

/** @param {string} id @param {{side: string, size: number} | null} pref */
export function saveDockPref(id, pref) {
  try {
    const all = JSON.parse(localStorage.getItem(PREF_KEY) || "{}");
    if (pref) all[id] = pref;
    else delete all[id];
    localStorage.setItem(PREF_KEY, JSON.stringify(all));
  } catch (e) {}
}
