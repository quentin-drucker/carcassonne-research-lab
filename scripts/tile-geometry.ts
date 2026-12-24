// Works out field regions from a tile's drawn cities and roads alone. The catalog's hand-entered fields are never read,
// so comparing the two is a real check of the data.
import { SIDES, type Side, type TileType } from "../src/engine/tiles.ts";

export const SIZE = 100;
const ROAD_HALF_WIDTH = 4;
const JUNCTION_RADIUS = 10;
const MONASTERY_HALF_WIDTH = 15;
const CAP_DEPTH = 30;

// A point near each half-side, clockwise from the left half of N.
const PORTS = [[25, 0], [75, 0], [99, 25], [99, 75], [75, 99], [25, 99], [0, 75], [0, 25]] as const;
const MIDPOINTS = { N: [50, 0], E: [100, 50], S: [50, 100], W: [0, 50] } as const;

/** Distance from a side and position along it, both 0 to 100. */
function fromSide(side: string, x: number, y: number): [depth: number, along: number] {
  if (side === "N") return [y, x];
  if (side === "S") return [100 - y, x];
  return side === "W" ? [x, y] : [100 - x, y];
}

function inCap(side: string, x: number, y: number): boolean {
  const [depth, along] = fromSide(side, x, y);
  return depth < (4 * CAP_DEPTH * along * (100 - along)) / 10000;
}

export function inCity(sides: readonly string[], x: number, y: number): boolean {
  if (sides.length === 1) return inCap(sides[0]!, x, y);
  const missing = SIDES.filter((s) => !sides.includes(s));
  const opposite = sides.length === 2 && fromSide(sides[0]!, x, y)[0] + fromSide(sides[1]!, x, y)[0] === 100;
  if (sides.length === 2 && !opposite) return fromSide(sides[0]!, x, y)[0] + fromSide(sides[1]!, x, y)[0] < 100;
  return !missing.some((s) => inCap(s, x, y));
}

const isCurve = (sides: readonly string[]) => sides.length === 2 && !["NS", "SN", "EW", "WE"].includes(sides.join(""));

function onRoad(sides: readonly string[], x: number, y: number): boolean {
  if (isCurve(sides)) {
    const cx = sides.includes("E") ? 100 : 0;
    const cy = sides.includes("S") ? 100 : 0;
    return Math.abs(Math.hypot(x - cx, y - cy) - 50) < ROAD_HALF_WIDTH;
  }
  return sides.some((side) => {
    const [depth, along] = fromSide(side, x, y);
    return depth <= 50 && Math.abs(along - 50) < ROAD_HALF_WIDTH;
  });
}

/** SVG path for a road, ending at the tile center when it leaves by one side only. */
export function roadPath(sides: readonly string[]): string {
  const [a, b] = sides.map((s) => MIDPOINTS[s as keyof typeof MIDPOINTS]);
  if (isCurve(sides)) return `M${a} A50,50 0 0 0 ${b}`;
  return `M${a} L${b ?? "50,50"}`;
}

const CORNERS = { N: "0,0", E: "100,0", S: "100,100", W: "0,100" } as const;
const NEXT = { N: "E", E: "S", S: "W", W: "N" } as const;
const CENTERS = { N: "50,60", E: "40,50", S: "50,40", W: "60,50" } as const;

/** SVG path for a city, matching inCity. Use the even-odd fill rule. */
export function cityPath(sides: readonly Side[]): string {
  const cap = (s: Side) => `M${CORNERS[s]} Q${CENTERS[s]} ${CORNERS[NEXT[s]]}Z`;
  if (sides.length === 1) return cap(sides[0]!);
  const missing = SIDES.filter((s) => !sides.includes(s));
  if (isCurve(sides)) {
    const first = sides.find((s) => sides.includes(NEXT[s]))!;
    return `M${CORNERS[first]} L${CORNERS[NEXT[first]]} L${CORNERS[NEXT[NEXT[first]]]}Z`;
  }
  return `M0,0H100V100H0Z ${missing.map(cap).join(" ")}`;
}

export const isJunction = (tile: TileType) => tile.roads.length > 1;

export type Cell = { kind: "city" | "road" | "building" | "field"; index: number };

/** Classifies every cell, then flood-fills what is left into field regions. */
export function rasterize(tile: TileType): Cell[] {
  const cells: Cell[] = [];
  for (let i = 0; i < SIZE * SIZE; i++) {
    const x = (i % SIZE) + 0.5;
    const y = Math.floor(i / SIZE) + 0.5;
    const city = tile.cities.findIndex((c) => inCity(c.sides, x, y));
    const road = tile.roads.findIndex((r) => onRoad(r.sides, x, y));
    const building =
      (tile.monastery && Math.max(Math.abs(x - 50), Math.abs(y - 50)) < MONASTERY_HALF_WIDTH) ||
      (isJunction(tile) && Math.hypot(x - 50, y - 50) < JUNCTION_RADIUS);
    if (city >= 0) cells.push({ kind: "city", index: city });
    else if (building) cells.push({ kind: "building", index: 0 });
    else if (road >= 0) cells.push({ kind: "road", index: road });
    else cells.push({ kind: "field", index: -1 });
  }
  let region = 0;
  for (let start = 0; start < cells.length; start++) {
    if (cells[start]!.kind !== "field" || cells[start]!.index >= 0) continue;
    const queue = [start];
    cells[start]!.index = region;
    while (queue.length) {
      // Diagonal steps keep the pixels where two walls meet in one region. Roads are too wide to be crossed this way.
      for (const next of neighbors(queue.pop()!, true)) {
        const cell = cells[next]!;
        if (cell.kind === "field" && cell.index < 0) {
          cell.index = region;
          queue.push(next);
        }
      }
    }
    region++;
  }
  return cells;
}

function neighbors(i: number, diagonal = false): number[] {
  const x = i % SIZE;
  const y = Math.floor(i / SIZE);
  const found: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const steps = Math.abs(dx) + Math.abs(dy);
      if (steps === 0 || (steps === 2 && !diagonal)) continue;
      if (x + dx >= 0 && x + dx < SIZE && y + dy >= 0 && y + dy < SIZE) found.push((y + dy) * SIZE + x + dx);
    }
  return found;
}

/** Fields as the drawing implies them, in the catalog's format, ordered by lowest port. */
export function fieldsFromDrawing(tile: TileType, cells = rasterize(tile)): TileType["fields"] {
  const fields = new Map<number, { ports: number[]; cities: Set<number> }>();
  cells.forEach((cell, i) => {
    if (cell.kind !== "field") return;
    const field = fields.get(cell.index) ?? { ports: [], cities: new Set<number>() };
    fields.set(cell.index, field);
    for (const n of neighbors(i)) if (cells[n]!.kind === "city") field.cities.add(cells[n]!.index);
  });
  PORTS.forEach(([x, y], port) => {
    const cell = cells[y * SIZE + x]!;
    if (cell.kind === "field") fields.get(cell.index)!.ports.push(port);
  });
  return [...fields.values()].map((f) => ({ ports: f.ports, cities: [...f.cities].sort() }));
}
