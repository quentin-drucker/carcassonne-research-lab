import type { Emblem } from "./tokens.ts";

// Line icons on a 24 by 24 grid: 1.75 stroke, round ends, no fill. Always shown with a text label or an accessible name.
export const ICONS = {
  city: "M4 20V7h3v3h3V7h4v3h3V7h3v13ZM10 20v-4a2 2 0 0 1 4 0v4",
  road: "M5 21C5 13 13 12 13 3M11 21c0-7 8-9 8-18",
  field: "M3 7c6-3 12 3 18 0M3 13c6-3 12 3 18 0M3 19c6-3 12 3 18 0",
  monastery: "M12 2v5M10 4h4M5 21v-9l7-5 7 5v9ZM10 21v-4h4v4",
  meeple: "M5.2 21.5L10.0 21.5L12.0 17.8L14.0 21.5L18.8 21.5L18.8 20.2L16.0 14.7L16.0 13.4L20.6 12.5L20.8 10.1L15.5 8.7L14.6 7.9L15.3 5.9L14.2 3.7L12.0 2.8L9.8 3.7L8.7 5.9L9.4 7.9L8.5 8.7L3.2 10.1L3.4 12.5L8.0 13.4L8.0 14.7L5.2 20.2Z",
  play: "M7 4l13 8-13 8Z",
  pause: "M8 4v16M16 4v16",
  previous: "M19 5L9 12l10 7ZM5 5v14",
  next: "M5 5l10 7-10 7ZM19 5v14",
  overlays: "M12 3l9 5-9 5-9-5ZM3 13l9 5 9-5",
  topView: "M4 4h16v16H4ZM4 12h16M12 4v16",
  frameBoard: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
  warning: "M12 3l10 18H2ZM12 10v5M12 18v.2",
};

/** Filled shapes on the same grid, one per player. */
export const EMBLEMS: Record<Emblem, string> = {
  circle: "M12 3a9 9 0 0 1 0 18a9 9 0 0 1 0-18Z",
  square: "M4 4h16v16H4Z",
  diamond: "M12 1.5L22.5 12L12 22.5L1.5 12Z",
  triangle: "M12 2.5L22.5 21h-21Z",
  cross: "M8.5 3h7v5.5H21v7h-5.5V21h-7v-5.5H3v-7h5.5Z",
};
