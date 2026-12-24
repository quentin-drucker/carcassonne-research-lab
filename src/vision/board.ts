// Finds a board in a photo and reads its tiles. Starts from the piece that looks most like a tile and grows the grid from there, so the table does not matter.
import data from "../../data/tiles/looks.json" with { type: "json" };
import { TILES } from "../engine/tiles.ts";
import { type Homography, type Point, Pyramid, type Quad, distance, fit, solve, through } from "./image.ts";

export const SIZE = data.size;
const DEPTH = SIZE * SIZE * 3, COARSE = 8;

/** What each tile looks like from above, upright: SIZE x SIZE colors, 0 to 1. */
export const LOOKS: Float32Array[] = TILES.map((t) => {
  const text = (data.looks as Record<string, string>)[t.id]!;
  return Float32Array.from({ length: DEPTH }, (_, i) => parseInt(text.slice(i * 2, i * 2 + 2), 16) / 255);
});

/** Turns a square picture clockwise. */
export function turned(picture: Float32Array, size: number, rotation: number): Float32Array {
  let now = picture;
  for (let r = 0; r < rotation; r++) {
    const next = new Float32Array(now.length);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (let c = 0; c < 3; c++) next[(x * size + size - 1 - y) * 3 + c] = now[(y * size + x) * 3 + c]!;
    now = next;
  }
  return now;
}

/** The colors without the overall color, brightness and contrast, as a vector of length 1. */
function feature(picture: Float32Array, out = new Float32Array(picture.length)): Float32Array {
  const n = picture.length / 3;
  for (let c = 0; c < 3; c++) {
    let mean = 0;
    for (let i = c; i < picture.length; i += 3) mean += picture[i]!;
    mean /= n;
    for (let i = c; i < picture.length; i += 3) out[i] = picture[i]! - mean;
  }
  let sum = 1e-6;
  for (const v of out) sum += v * v;
  const scale = 1 / Math.sqrt(sum);
  for (let i = 0; i < out.length; i++) out[i]! *= scale;
  return out;
}

function shrunk(picture: Float32Array): Float32Array {
  const step = SIZE / COARSE, out = new Float32Array(COARSE * COARSE * 3);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) for (let c = 0; c < 3; c++) out[(Math.floor(y / step) * COARSE + Math.floor(x / step)) * 3 + c]! += picture[(y * SIZE + x) * 3 + c]! / step ** 2;
  return out;
}

/** Every tile in every turn, as type * 4 + rotation. */
const KNOWN = LOOKS.flatMap((look) => [0, 1, 2, 3].map((r) => feature(turned(look, SIZE, r))));
const KNOWN_COARSE = LOOKS.flatMap((look) => [0, 1, 2, 3].map((r) => feature(shrunk(turned(look, SIZE, r)))));

function dot(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i]! * b[i]!;
  return sum;
}

function closest(f: Float32Array, known: Float32Array[]): { which: number; score: number } {
  let which = 0, score = -1;
  for (let i = 0; i < known.length; i++) { const s = dot(f, known[i]!); if (s > score) { score = s; which = i; } }
  return { which, score };
}

export interface Cell { column: number; row: number; quad: Quad; /** Likeness to every tile and turn, by type * 4 + rotation. */ scores: Float32Array; best: number; /** How the lamp colors this tile: photo color divided by true color. */ light: Light }
export type Light = [number, number, number];

const square = (x: number, y: number, side: number): Quad => [{ x, y }, { x: x + side, y }, { x: x + side, y: y + side }, { x, y: y + side }];

/** Places in the photo that look like a tile, best first. */
export function seeds(photo: Pyramid): { quad: Quad; score: number }[] {
  const { width, height } = photo.levels[0]!, found: { quad: Quad; score: number }[] = [], picture = new Float32Array(COARSE * COARSE * 3), f = new Float32Array(picture.length);
  for (let side = Math.min(width, height) / 2.2; side > Math.max(width, height) / 22; side /= 1.13) {
    for (let y = 0; y + side <= height; y += side / 6) for (let x = 0; x + side <= width; x += side / 6) {
      const quad = square(x, y, side), { score } = closest(feature(photo.sample(quad, COARSE, picture), f), KNOWN_COARSE);
      if (score > 0.6) found.push({ quad, score });
    }
  }
  found.sort((a, b) => b.score - a.score);
  const kept: typeof found = [];
  for (const s of found) if (kept.length < 24 && kept.every((k) => distance(k.quad[0], s.quad[0]) > distance(s.quad[0], s.quad[1]) / 2)) kept.push(s);
  return kept.map(({ quad }) => settle(photo, quad)).sort((a, b) => b.score - a.score);
}

/** Moves the corners until the piece looks most like some tile. `free` also lets each corner move by itself. */
export function settle(photo: Pyramid, quad: Quad, free = false): { quad: Quad; score: number; which: number } {
  const picture = new Float32Array(DEPTH), f = new Float32Array(DEPTH), look = (q: Quad) => closest(feature(photo.sample(q, SIZE, picture), f), KNOWN);
  let best = { quad, ...look(quad) };
  for (let step = distance(quad[0], quad[1]) * (free ? 0.04 : 0.08); step > distance(quad[0], quad[1]) * 0.006; step /= 2) {
    for (let improved = true, rounds = 0; improved && rounds < 6; rounds++) {
      improved = false;
      for (const change of [...WHOLE, ...(free ? CORNERS : [])]) for (const sign of [1, -1]) {
        const next = best.quad.map((p, i) => ({ x: p.x + sign * step * change[i * 2]!, y: p.y + sign * step * change[i * 2 + 1]! })) as Quad, seen = look(next);
        if (seen.score > best.score + 1e-4) { best = { quad: next, ...seen }; improved = true; }
      }
    }
  }
  return best;
}
/** Right, down, larger, turned. */
const WHOLE = [[1, 0, 1, 0, 1, 0, 1, 0], [0, 1, 0, 1, 0, 1, 0, 1], [-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5], [0.5, -0.5, 0.5, 0.5, -0.5, 0.5, -0.5, -0.5]];
const CORNERS = Array.from({ length: 8 }, (_, i) => Array.from({ length: 8 }, (_, k) => (i === k ? 1 : 0)));

/** The same tiles as colors, by type * 4 + rotation. */
export const VIEWS = LOOKS.flatMap((look) => [0, 1, 2, 3].map((r) => turned(look, SIZE, r)));
const ratios = new Float32Array(SIZE * SIZE);

const off = new Float32Array(SIZE * SIZE), order = new Float32Array(SIZE * SIZE);
/** Color difference at which a spot counts as something else, and the share of a tile that a meeple and its shadow may cover. */
const OTHER = 0.45, COVERED = 0.3;

/** The brightness that fits most of the picture, once the color of the light is taken out. A tile is never much brighter or darker than the one next to it. */
function brightness(picture: Float32Array, view: Float32Array, light: Light): number {
  for (let i = 0, o = 0; o < picture.length; i++, o += 3) ratios[i] = (picture[o]! / light[0] + picture[o + 1]! / light[1] + picture[o + 2]! / light[2] + 0.02) / (view[o]! + view[o + 1]! + view[o + 2]! + 0.02);
  return Math.max(0.65, Math.min(1.5, ratios.sort()[ratios.length >> 1]!));
}

/** How well the picture fits a tile, up to 1: the average of equal hues, and of equal patterns in the part that fits best. So a meeple costs little, and a bare table fits nothing. */
export function likeness(picture: Float32Array, view: Float32Array, light: Light): number {
  const b = brightness(picture, view, light), n = off.length;
  let hue = 0;
  for (let i = 0, o = 0; i < n; i++, o += 3) {
    const r = picture[o]! / light[0] / b - view[o]!, g = picture[o + 1]! / light[1] / b - view[o + 1]!, l = picture[o + 2]! / light[2] / b - view[o + 2]!, mean = (r + g + l) / 3;
    off[i] = 0.6 * Math.abs(mean) + 1.6 * (Math.abs(r - mean) + Math.abs(g - mean) + Math.abs(l - mean));
    hue += Math.min(OTHER, off[i]!);
  }
  order.set(off);
  const limit = order.sort()[Math.floor(n * (1 - COVERED))]!;
  let ab = 0, aa = 1e-6, bb = 1e-6;
  for (let c = 0; c < 3; c++) {
    let count = 0, sa = 0, sb = 0, xx = 0, yy = 0, xy = 0;
    for (let i = 0; i < n; i++) if (off[i]! <= limit) { const x = picture[i * 3 + c]! / light[c]!, y = view[i * 3 + c]!; count++; sa += x; sb += y; xx += x * x; yy += y * y; xy += x * y; }
    ab += xy - (sa * sb) / count; aa += xx - (sa * sa) / count; bb += yy - (sb * sb) / count;
  }
  return (1 - hue / OTHER / n + ab / Math.sqrt(aa * bb)) / 2;
}

/** The light on a tile that is not covered much, from the middle of all color ratios. */
function lightOn(picture: Float32Array, view: Float32Array): Light {
  return [0, 1, 2].map((c) => {
    for (let i = 0; i < ratios.length; i++) ratios[i] = (picture[i * 3 + c]! + 0.01) / (view[i * 3 + c]! + 0.01);
    return ratios.sort()[ratios.length >> 1]!;
  }) as Light;
}

/** Likeness from which a place next to a tile counts as a tile, and what each side that does not match its neighbor costs. */
const TILE = 0.5, MISMATCH = 0.12;
/** A tile beyond a gap must be clearer than that. The gap between two tiles may be less clear: a meeple can cover much of it. */
const BEYOND = 0.62, GAP = 0.36, FAR = [[0, -2], [1, -1], [2, 0], [1, 1], [0, 2], [-1, 1], [-2, 0], [-1, -1]] as const;
const STEPS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
/** The four sides of every tile in every turn, from the top, clockwise. */
const EDGES = TILES.flatMap((t) => [0, 1, 2, 3].map((r) => t.edges.slice(4 - r) + t.edges.slice(0, 4 - r)));

/** Where a grid of squares lies in the photo. Perspective needs many tiles to measure, so a few tiles give a grid without it. */
function gridOf(cells: Cell[]): Homography {
  const from = cells.flatMap((c) => square(c.column, c.row, 1)), to = cells.flatMap((c) => c.quad);
  if (cells.length >= 6) return fit(from, to);
  // The same fit, held flat by copies of the points mirrored through their center, which cancel all perspective.
  const middle = (p: Point[]): Point => ({ x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length }), a = middle(from), b = middle(to);
  return fit([...from, ...from.map((p) => ({ x: 2 * a.x - p.x, y: 2 * a.y - p.y }))], [...to, ...to.map((p) => ({ x: 2 * b.x - p.x, y: 2 * b.y - p.y }))]);
}

/** Reads the grid outward from one tile, the clearest places first. */
export function grow(photo: Pyramid, seed: Quad): { cells: Cell[]; grid: Homography } {
  const cells = new Map<string, Cell>(), { width, height } = photo.levels[0]!, picture = new Float32Array(DEPTH), f = new Float32Array(DEPTH);
  const first = settle(photo, seed, true), all = () => [...cells.values()], at = (column: number, row: number) => cells.get(`${column},${row}`);
  /** What the sides that do not match cost a tile here. */
  const clash = (column: number, row: number, which: number): number => STEPS.reduce((sum, [dx, dy], side) => {
    const near = at(column + dx, row + dy);
    return sum + (near && EDGES[near.best]![(side + 2) % 4] !== EDGES[which]![side] ? MISMATCH : 0);
  }, 0);
  const look = (column: number, row: number, guess: Quad, light: Light): Cell | null => {
    if (!guess.every((p) => p.x > -0.03 * width && p.x < 1.03 * width && p.y > -0.03 * height && p.y < 1.03 * height)) return null;
    const side = distance(guess[0], guess[1]);
    let quad = guess, best = 0, score = -1;
    // Tiles are laid by hand, so look a little around the guess. The quick likeness picks which tiles to compare with care.
    for (const y of [-0.05, 0, 0.05]) for (const x of [-0.05, 0, 0.05]) {
      const next = guess.map((p) => ({ x: p.x + x * side, y: p.y + y * side })) as Quad;
      feature(photo.sample(next, SIZE, picture), f);
      const quick = KNOWN.map((k, i) => ({ i, s: dot(f, k) - clash(column, row, i) })).sort((a, b) => b.s - a.s).slice(0, 20);
      for (const { i } of quick) { const s = likeness(picture, VIEWS[i]!, light) - clash(column, row, i); if (s > score) { score = s; best = i; quad = next; } }
    }
    if (score < GAP - 0.04) return null;
    for (let step = side * 0.025; step > side * 0.006; step /= 2) for (let improved = true, rounds = 0; improved && rounds < 4; rounds++) {
      improved = false;
      for (const change of WHOLE) for (const sign of [1, -1]) {
        const next = quad.map((p, i) => ({ x: p.x + sign * step * change[i * 2]!, y: p.y + sign * step * change[i * 2 + 1]! })) as Quad;
        if (next.some((p, i) => distance(p, guess[i]!) > 0.12 * side)) continue;
        const s = likeness(photo.sample(next, SIZE, picture), VIEWS[best]!, light) - clash(column, row, best);
        if (s > score + 1e-4) { quad = next; score = s; improved = true; }
      }
    }
    photo.sample(quad, SIZE, picture);
    const scores = Float32Array.from(VIEWS, (v) => likeness(picture, v, light));
    best = pick(column, row, scores);
    const b = brightness(picture, VIEWS[best]!, light);
    return { column, row, quad, scores, best, light: light.map((l) => l * b) as Light };
  };
  const pick = (column: number, row: number, scores: Float32Array): number => {
    let best = 0, top = -9;
    scores.forEach((s, i) => { const v = s - clash(column, row, i); if (v > top) { top = v; best = i; } });
    return best;
  };
  const worth = (c: Cell): number => c.scores[c.best]! - clash(c.column, c.row, c.best);

  const start = look(0, 0, first.quad, lightOn(photo.sample(first.quad, SIZE, picture), VIEWS[first.which]!));
  if (!start) return { cells: [], grid: fit(square(0, 0, 1), first.quad) };
  cells.set("0,0", start);
  const waiting = new Map<string, Cell | null>();
  let gaps = false; // Only once nothing next to the board is left.
  while (cells.size < 90) {
    const grid = gridOf(all());
    for (const c of all()) for (const [dx, dy] of [...STEPS, ...(gaps ? FAR : [])]) {
      const column = c.column + dx, row = c.row + dy, key = `${column},${row}`;
      if (cells.has(key) || waiting.has(key)) continue;
      const lights = [...STEPS, ...(gaps ? FAR : [])].flatMap(([x, y]) => at(column + x, row + y)?.light ?? []), light = [0, 1, 2].map((i) => lights.filter((_, k) => k % 3 === i).reduce((s, l) => s + l, 0) / (lights.length / 3)) as Light;
      waiting.set(key, look(column, row, square(column, row, 1).map((p) => through(grid, p.x, p.y)) as Quad, light));
    }
    const touching = (c: Cell) => STEPS.filter(([dx, dy]) => at(c.column + dx, c.row + dy)).length, needed = (c: Cell) => [BEYOND, TILE, GAP][Math.min(2, gaps ? touching(c) : 1)]!;
    const next = [...waiting.values()].filter((c) => c !== null).filter((c) => worth(c) >= needed(c)).sort((a, b) => worth(b) - worth(a))[0];
    if (!next) { if (gaps) break; gaps = true; continue; }
    cells.set(`${next.column},${next.row}`, next);
    // A new tile says more about its neighbors, and early on about the whole grid.
    if (cells.size < 8) waiting.clear();
    else { waiting.delete(`${next.column},${next.row}`); for (const [dx, dy] of STEPS) waiting.delete(`${next.column + dx},${next.row + dy}`); }
  }
  // What the gaps never joined to the board was no tile.
  const joined = new Set(["0,0"]);
  for (const k of joined) { const c = cells.get(k)!; for (const [dx, dy] of STEPS) if (at(c.column + dx, c.row + dy)) joined.add(`${c.column + dx},${c.row + dy}`); }
  for (const k of [...cells.keys()]) if (!joined.has(k)) cells.delete(k);
  // Now that every neighbor is known, let each tile change its mind.
  for (let changed = true, rounds = 0; changed && rounds < 5; rounds++) {
    changed = false;
    for (const c of all()) { const best = pick(c.column, c.row, c.scores); if (best !== c.best) { c.best = best; changed = true; } }
  }
  for (const c of all()) c.best = withShield(photo, c);
  return { cells: all(), grid: gridOf(all()) };
}

/** Pairs of tiles that differ only by a shield, both ways. */
const TWIN = new Map(TILES.flatMap((t, i) => { const k = TILES.findIndex((o) => o.id === `${t.id}-pennant`); return k < 0 ? [] : [[i, k], [k, i]] as [number, number][]; }));
const blueness = (p: Float32Array, i: number, light: Light): number => { const r = p[i]! / light[0], g = p[i + 1]! / light[1], b = p[i + 2]! / light[2]; return b / (r + g + b + 0.05); };

/** Shields are too small to change the likeness much, so look for their blue and white at the spot where the two tiles differ. */
function withShield(photo: Pyramid, cell: Cell): number {
  const type = cell.best >> 2, twin = TWIN.get(type);
  if (twin === undefined) return cell.best;
  const shielded = TILES[type]!.id.endsWith("-pennant") ? type : twin, plain = shielded === type ? twin : type, rotation = cell.best & 3, one: Light = [1, 1, 1];
  const a = VIEWS[shielded * 4 + rotation]!, b = VIEWS[plain * 4 + rotation]!, picture = photo.sample(cell.quad, SIZE);
  let spot = 0, most = -1;
  for (let i = 0; i < SIZE * SIZE; i++) { const d = blueness(a, i * 3, one) - blueness(b, i * 3, one); if (d > most) { most = d; spot = i; } }
  let seen = 0;
  const x = spot % SIZE, y = Math.floor(spot / SIZE);
  for (let v = Math.max(0, y - 1); v <= Math.min(SIZE - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(SIZE - 1, x + 1); u++) seen = Math.max(seen, blueness(picture, (v * SIZE + u) * 3, cell.light));
  const without = blueness(b, spot * 3, one), withIt = blueness(a, spot * 3, one);
  return (seen > (without + withIt) / 2 ? shielded : plain) * 4 + rotation;
}

/** How to mix the photo's colors so that the tiles read so far look like they should. Lamps, cameras and screens all shift colors. */
function trueColors(photo: Pyramid, cells: readonly Cell[]): number[][] {
  const sums = [0, 1, 2].map(() => [0, 1, 2].map(() => new Float64Array(4))), picture = new Float32Array(DEPTH);
  const typical = [0, 1, 2].map((c) => cells.map((q) => q.light[c]!).sort((a, b) => a - b)[cells.length >> 1]!);
  for (const cell of cells) {
    const view = VIEWS[cell.best]!, shade = (cell.light[0] + cell.light[1] + cell.light[2]) / (typical[0]! + typical[1]! + typical[2]!);
    likeness(photo.sample(cell.quad, SIZE, picture), view, cell.light); // Leaves the difference of every spot in `off`.
    order.set(off);
    const limit = order.sort()[Math.floor(off.length * (1 - COVERED))]!;
    for (let i = 0; i < off.length; i++) if (off[i]! <= limit) {
      const seen = [0, 1, 2].map((c) => picture[i * 3 + c]! / typical[c]! / shade);
      for (let c = 0; c < 3; c++) for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) sums[c]![a]![b]! += seen[a]! * seen[b]!; sums[c]![a]![3]! += seen[a]! * view[i * 3 + c]!; }
    }
  }
  // Held toward no change, because a few tiles show few colors.
  return sums.map((rows, c) => { const hold = 0.02 * (rows[0]![0]! + rows[1]![1]! + rows[2]![2]!); rows.forEach((row, a) => { row[a]! += hold; if (a === c) row[3]! += hold; }); return solve(rows).map((m, a) => m / typical[a]!); });
}

/** The board in a photo: the best of a few starts, read once more in its true colors. `photo` is the corrected photo. */
export function readBoard(photo: Pyramid): { cells: Cell[]; photo: Pyramid } | null {
  let best: { cells: Cell[]; photo: Pyramid } | null = null, most = 0;
  const keep = (cells: Cell[], from: Pyramid) => { const total = cells.reduce((s, c) => s + c.scores[c.best]! - TILE + 0.05, 0); if (total > most) { most = total; best = { cells, photo: from }; } };
  const middle = (q: Quad): Point => ({ x: (q[0].x + q[2].x) / 2, y: (q[0].y + q[2].y) / 2 }), covered: Quad[] = [];
  for (const { quad } of seeds(photo).slice(0, 5)) {
    if (covered.some((q) => distance(middle(q), middle(quad)) < 0.3 * distance(q[0], q[1]))) continue; // It would lead to the same board.
    const { cells } = grow(photo, quad);
    keep(cells, photo);
    if (cells.length > 5) covered.push(...cells.map((c) => c.quad));
  }
  for (let round = 0; round < 2 && best; round++) {
    const { cells, photo: from } = best as { cells: Cell[]; photo: Pyramid }, clear = cells.toSorted((a, b) => b.scores[b.best]! - a.scores[a.best]!);
    if (clear.length < 3) break;
    const better = from.recolored(trueColors(from, clear.slice(0, Math.max(3, Math.ceil(clear.length * 0.7)))));
    keep(grow(better, clear[0]!.quad).cells, better);
  }
  return best;
}
