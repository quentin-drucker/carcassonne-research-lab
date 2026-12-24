// The single source for how the project looks. Everything visual reads its colors, type and spacing from here.
// docs/style-guide.html shows these values, and tests/design.test.ts checks them.

export type Emblem = "circle" | "square" | "diamond" | "triangle" | "cross";

/** The wooden meeples of the classic edition, measured on photos of Quentin's set. The only place player colors are written down. */
export const WOOD = { red: "#c91418", yellow: "#f7bd12", green: "#1a7f2e", blue: "#1c69a8", black: "#1c1b1a" };

/**
 * By seat. One color per player everywhere: board, scoreboard, timeline and charts.
 * Real meeples were not chosen for color blindness, so the emblem repeats the color, marks get an outline,
 * and green, which is hard to tell from red, comes last.
 */
export const PLAYERS: { name: string; color: string; emblem: Emblem }[] = [
  { name: "Red", color: WOOD.red, emblem: "circle" },
  { name: "Blue", color: WOOD.blue, emblem: "square" },
  { name: "Yellow", color: WOOD.yellow, emblem: "diamond" },
  { name: "Black", color: WOOD.black, emblem: "triangle" },
  { name: "Green", color: WOOD.green, emblem: "cross" },
];

/** Base colors of the painted miniature. Materials may vary them slightly. */
export const TERRAIN = {
  grass: "#7d8f55",
  grassLight: "#94a062",
  crop: "#a99a4e",
  tree: "#5d7a50",
  treeLight: "#7d9156",
  soil: "#6d543c",
  road: "#c9b48c",
  cityFloor: "#b9a27d",
  stone: "#aaa494",
  plaster: "#e6dac0",
  roof: "#a65c43",
  roofDark: "#8c4a38",
  timber: "#5b4330",
};

export interface Theme {
  /** Behind everything. */
  page: string;
  /** Raised areas: sidebars, chart areas, menus. */
  panel: string;
  text: string;
  mutedText: string;
  /** Links, the current page, the main button. */
  accent: string;
  warning: string;
  /** Edges of buttons and inputs. */
  control: string;
  /** Dividers and gridlines. Decorative, so contrast is low on purpose. */
  line: string;
  /** For up to four agents or groups, always in this order: red, blue, green and yellow, close to the meeples. Everything else is `context` with a label. */
  series: [string, string, string, string];
  context: string;
  /** Low to high. */
  sequential: string[];
  /** Worse, neutral, better. */
  diverging: string[];
}

export const THEMES: { reading: Theme; analysis: Theme } = {
  reading: {
    page: "#f2ebdd",
    panel: "#faf6ec",
    text: "#292f2b",
    mutedText: "#5f6056",
    accent: "#405b40",
    warning: "#8f3f27",
    control: "#7d7763",
    line: "#d9cfba",
    series: ["#be2325", "#1c69a8", "#0d3c1e", "#a5801c"],
    context: "#87826f",
    sequential: ["#dfe3cd", "#b9c6a1", "#8fa577", "#668256", "#405b40", "#243a28"],
    diverging: ["#b01f21", "#d38f87", "#ddd5c6", "#88a9c9", "#1c5f98"],
  },
  analysis: {
    page: "#1f2521",
    panel: "#292f2b",
    text: "#f2ebdd",
    mutedText: "#b8b2a3",
    accent: "#a8b68b",
    warning: "#eda184",
    control: "#7f8a80",
    line: "#424b45",
    series: ["#d94547", "#387cb3", "#6bb084", "#f5b914"],
    context: "#8a8d82",
    sequential: ["#37453a", "#4d664c", "#698560", "#8aa37a", "#b1c39b", "#dde6c9"],
    diverging: ["#e8716c", "#98484a", "#4a4f4a", "#3f6c94", "#74aedd"],
  },
};

export const TYPE = {
  heading: '"Alegreya", Georgia, serif',
  body: '"Alegreya Sans", "Segoe UI", system-ui, sans-serif',
  /** Pixels. Each step is about 1.25 times the last. */
  sizes: { small: 15, body: 18, lead: 22, section: 28, title: 36, display: 48 },
  lineHeight: { text: 1.5, heading: 1.15 },
  /** Characters per line in running text. */
  measure: 70,
};

/** Pixels. Use no other gaps. */
export const SPACE = [4, 8, 12, 16, 24, 32, 48, 72];

export const RADIUS = { control: 4, panel: 8 };

/** Milliseconds. With reduced motion on, everything is instant. */
export const MOTION = { control: 120, panel: 200, tile: 350, arrival: 600 };

/** The playing table and the room behind it. Dark and warm, so the board stays the brightest thing in view. */
export const ROOM = {
  dark: "#120c09",
  wood: "#3b2015", woodLight: "#5c3521", woodDark: "#1f110b", wallpaper: "#1e2f27", damask: "#2c4236", brass: "#a07c3c",
  velvet: "#5e1f22", velvetDark: "#3d1216", stone: "#5a5046", stoneDark: "#3b342d", soot: "#0d0807", ember: "#d9601f", flame: "#ffc566", glow: "#ff9a3d", wax: "#e6d8b4",
  night: "#16233a", dusk: "#5d6a72", hills: ["#25382b", "#34462f"], books: ["#5b2320", "#2f4636", "#2b3a52", "#6a4a25", "#46284a", "#3a2a1e", "#7a5f3a"],
};

/** The table every game lies on. Change it here, or try another one with ?table=NAME. */
export const TABLE: TableKind = "oak";

/** Kinds of playing table. The top is one piece, boards joined without gaps, or planks with gaps and pegs. Felt lies inside a wooden rim. */
export const TABLES = {
  oak: { name: "Honey oak", base: "#927659", dark: "#634a35", light: "#b39a7b", boards: "joined", felt: null },
  mahogany: { name: "Mahogany", base: "#573228", dark: "#2f1c18", light: "#7f5445", boards: "one", felt: null },
  walnut: { name: "Walnut", base: "#4f3e36", dark: "#2a201b", light: "#786256", boards: "one", felt: null },
  ebony: { name: "Ebony", base: "#2f2b29", dark: "#191615", light: "#4d4642", boards: "one", felt: null },
  farmhouse: { name: "Farmhouse planks", base: "#6b5644", dark: "#3b2d22", light: "#92795f", boards: "planks", felt: null },
  felt: { name: "Felt top", base: "#573228", dark: "#2f1c18", light: "#7f5445", boards: "one", felt: "#4c2f2c" },
} as const;
export type TableKind = keyof typeof TABLES;

/** Degrees. Azimuth is where the camera or sun stands: 0 east, 90 north. The field of view is vertical. */
export const VIEW = {
  camera: { azimuth: -52, elevation: 37, fieldOfView: 16 },
  sun: { azimuth: 10, elevation: 44, color: "#fff7e9", strength: 3 },
  sky: { above: "#dde7f6", below: "#ada68e", strength: 2.36 },
  exposure: 0.93,
};

/** One theme as CSS custom properties. */
export function cssVariables(theme: Theme): string {
  const name = (key: string) => "--" + key.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
  return Object.entries(theme)
    .flatMap(([key, value]) => (typeof value === "string" ? [`${name(key)}:${value}`] : (value as string[]).map((v, i) => `${name(key)}-${i + 1}:${v}`)))
    .join(";");
}
