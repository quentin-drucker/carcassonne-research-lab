// Finds the meeples on a board that has been read: spots that look nothing like the tile below them, in one of the five colors of the game.
import { type Cell, SIZE, VIEWS } from "./board.ts";
import { type Pyramid, distance } from "./image.ts";

/** Colors of the base game's meeples, as shares of red, green and blue under white light. */
export const MEEPLE_COLORS = ["red", "yellow", "green", "blue", "black"] as const;
export type MeepleColor = (typeof MEEPLE_COLORS)[number];
/** `x` and `y` are grid coordinates with y pointing down: 2.5, 0.5 is the middle of the third tile. */
export interface FoundMeeple { color: MeepleColor; x: number; y: number; strength: number }

/** Which meeple a color could belong to, or null. `expected` is the tile's own color there. */
function meepleColor(r: number, g: number, b: number, er: number, eg: number, eb: number): MeepleColor | null {
  const sum = r + g + b + 0.005, expected = er + eg + eb + 0.02, hot = r / sum, green = g / sum, cold = b / sum;
  if (sum > 0.14 && cold > 0.355 && cold > 1.4 * hot && cold - eb / expected > 0.1) return "blue";
  if (green < 0.25 && (hot > 0.7 || (hot > 0.6 && hot - er / expected > 0.12))) return "red";
  if (green > 0.47 && hot < 0.36 && cold > 0.08 && hot - er / expected < -0.06) return "green";
  if (hot > 0.42 && green > 0.33 && cold < 0.1 && hot > 1.38 * green && sum > 0.75 && sum > 1.07 * expected) return "yellow";
  if (sum < 0.2 && sum < 0.3 * expected) return "black";
  return null;
}

/** Half the width of a meeple in samples, and the share of that square one color must fill. */
const REACH = 2, FULL = 0.34;

export function findMeeples(photo: Pyramid, cells: readonly Cell[], colors: readonly MeepleColor[] = MEEPLE_COLORS): FoundMeeple[] {
  const left = Math.min(...cells.map((c) => c.column)), top = Math.min(...cells.map((c) => c.row));
  const width = (Math.max(...cells.map((c) => c.column)) - left + 1) * SIZE, height = (Math.max(...cells.map((c) => c.row)) - top + 1) * SIZE;
  // One map of the whole board, because meeples stand across borders.
  const map = new Int8Array(width * height).fill(-1);
  for (const c of cells) {
    const picture = photo.sample(c.quad, SIZE), view = VIEWS[c.best]!;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const o = (y * SIZE + x) * 3, color = meepleColor(picture[o]! / c.light[0], picture[o + 1]! / c.light[1], picture[o + 2]! / c.light[2], view[o]!, view[o + 1]!, view[o + 2]!);
      if (color) map[((c.row - top) * SIZE + y) * width + (c.column - left) * SIZE + x] = MEEPLE_COLORS.indexOf(color);
    }
  }
  const found: FoundMeeple[] = [];
  for (const color of colors) {
    const k = MEEPLE_COLORS.indexOf(color);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      if (map[y * width + x] !== k) continue;
      let n = 0, sx = 0, sy = 0;
      for (let v = Math.max(0, y - REACH); v <= Math.min(height - 1, y + REACH); v++) for (let u = Math.max(0, x - REACH); u <= Math.min(width - 1, x + REACH); u++) if (map[v * width + u] === k) { n++; sx += u; sy += v; }
      const strength = n / (2 * REACH + 1) ** 2;
      if (strength >= FULL) found.push({ color, strength, x: (sx / n + 0.5) / SIZE + left, y: (sy / n + 0.5) / SIZE + top });
    }
  }
  found.sort((a, b) => b.strength - a.strength);
  const kept: FoundMeeple[] = [];
  for (const f of [...found.filter((m) => m.color !== "black"), ...found.filter((m) => m.color === "black")]) {
    if (kept.some((q) => distance(q, f) <= 0.38)) continue;
    // The shaded side of a blue or green meeple is nearly black, so a little of its color nearby decides.
    if (f.color === "black") for (const other of ["blue", "green"] as const) {
      let n = 0;
      const cx = Math.floor((f.x - left) * SIZE), cy = Math.floor((f.y - top) * SIZE), k = MEEPLE_COLORS.indexOf(other);
      for (let v = Math.max(0, cy - 4); v <= Math.min(height - 1, cy + 4); v++) for (let u = Math.max(0, cx - 4); u <= Math.min(width - 1, cx + 4); u++) if (map[v * width + u] === k) n++;
      if (n >= 4 && colors.includes(other)) f.color = other;
    }
    kept.push(f);
  }
  return kept;
}
