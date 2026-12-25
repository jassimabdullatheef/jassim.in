// Terminal colour themes. Single source of truth for the terminal and the
// project apps that run inside it.
export const THEMES = {
  // Neutral modern dark terminal: near-black background, white text, a
  // single cool-blue accent.
  modern: {
    bg: "#0b0b0d",
    bg2: "#141417",
    fg: "#ececef",
    dim: "#7d7d86",
    accent: "#6cb6ff",
    accent2: "#ffffff",
    border: "#26262b",
    link: "#8ab4f8",
    swatch: "#ececef",
  },
  green: {
    bg: "#070c08",
    bg2: "#0c130d",
    fg: "#9fe8b2",
    dim: "#4e7a5c",
    accent: "#3dd97a",
    accent2: "#b7ffd0",
    border: "#1b2e20",
    link: "#7de8a4",
    swatch: "#3dd97a",
  },
  amber: {
    bg: "#0d0904",
    bg2: "#141008",
    fg: "#f0c88a",
    dim: "#8a6a3a",
    accent: "#ffb32e",
    accent2: "#ffd98a",
    border: "#2b2010",
    link: "#ffc35c",
    swatch: "#ffb32e",
  },
  dracula: {
    bg: "#1e1f29",
    bg2: "#282a36",
    fg: "#f8f8f2",
    dim: "#6272a4",
    accent: "#bd93f9",
    accent2: "#ff79c6",
    border: "#3a3d4d",
    link: "#8be9fd",
    swatch: "#bd93f9",
  },
  "solar-dark": {
    bg: "#00212b",
    bg2: "#002b36",
    fg: "#93a1a1",
    dim: "#586e75",
    accent: "#268bd2",
    accent2: "#2aa198",
    border: "#0a3642",
    link: "#268bd2",
    swatch: "#268bd2",
  },
  "solar-light": {
    bg: "#fdf6e3",
    bg2: "#f4ecd7",
    fg: "#586e75",
    dim: "#93a1a1",
    accent: "#b58900",
    accent2: "#cb4b16",
    border: "#e5dcc3",
    link: "#268bd2",
    swatch: "#b58900",
  },
  nord: {
    bg: "#242933",
    bg2: "#2e3440",
    fg: "#d8dee9",
    dim: "#616e88",
    accent: "#88c0d0",
    accent2: "#a3be8c",
    border: "#3b4252",
    link: "#81a1c1",
    swatch: "#88c0d0",
  },
};

export const DEFAULT_THEME = "modern";
export const THEME_STORAGE_KEY = "jsm_theme";

const VARS = ["bg", "bg2", "fg", "dim", "accent", "accent2", "border", "link"];

/** @param {string} name */
function block(name) {
  const t = /** @type {Record<string, Record<string, string>>} */ (THEMES)[name];
  return VARS.map((v) => `--${v}:${t[v]};`).join("");
}

// One rule per theme, keyed off <html data-term="...">. The attribute is set
// by an inline script in app.html before first paint, so there is no flash of
// the default theme for returning visitors.
export const themeCss =
  `:root{${block(DEFAULT_THEME)}}` +
  Object.keys(THEMES)
    .map((k) => `:root[data-term="${k}"]{${block(k)}}`)
    .join("");

/** Read the theme the inline script applied. @returns {string} */
export function currentTheme() {
  if (typeof document === "undefined") return DEFAULT_THEME;
  const t = document.documentElement.getAttribute("data-term");
  return t && t in THEMES ? t : DEFAULT_THEME;
}

/** Apply and persist a theme. @param {string} name */
export function applyTheme(name) {
  if (typeof document === "undefined" || !(name in THEMES)) return;
  const root = document.documentElement;
  root.setAttribute("data-term", name);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, name);
  } catch (e) {}
}
