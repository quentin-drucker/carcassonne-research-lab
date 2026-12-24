import { TILES, rotateEdges, type Rotation } from "./tiles.ts";

// 71 tiles can reach at most 71 steps from the start. The outermost ring of cells always stays empty.
const REACH = 73;
const WIDTH = 2 * REACH + 1;
const EMPTY = -1;

export function cellOf(x: number, y: number): number {
  if (!Number.isInteger(x) || !Number.isInteger(y) || Math.abs(x) > REACH || Math.abs(y) > REACH) throw new RangeError(`off the board: ${x},${y}`);
  return (y + REACH) * WIDTH + x + REACH;
}
export const xOf = (cell: number): number => (cell % WIDTH) - REACH;
export const yOf = (cell: number): number => Math.floor(cell / WIDTH) - REACH;

/** 1 for cells that may hold a tile, 0 for the outer ring. */
const INSIDE = Uint8Array.from({ length: WIDTH * WIDTH }, (_, cell) => (Math.abs(xOf(cell)) < REACH && Math.abs(yOf(cell)) < REACH ? 1 : 0));

/** Steps to the neighboring cell on the N, E, S and W sides. */
const STEP = [WIDTH, 1, -WIDTH, -1] as const;

/** A placement packs a cell and a rotation into one number, so move lists need no objects. */
export const placement = (cell: number, rotation: number): number => cell * 4 + rotation;
export const placementCell = (p: number): number => p >> 2;
export const placementRotation = (p: number): Rotation => (p & 3) as Rotation;

// Each side takes 2 bits: 0 = no neighbor, then city, road, field. A cell's four sides fit in one byte.
const TERRAIN_BITS: Record<string, number> = { c: 1, r: 2, f: 3 };
const edgeBits = (edges: string) => [...edges].reduce((bits, letter, side) => bits | (TERRAIN_BITS[letter]! << (2 * side)), 0);

/** EDGES[type * 4 + rotation]: the tile's own four sides. */
const EDGES = Uint8Array.from(TILES.flatMap((t) => [0, 1, 2, 3].map((r) => edgeBits(rotateEdges(t.edges, r as Rotation)))));

/** Number of rotations that differ. A straight road has 2, since turning it halfway changes nothing. */
export const ROTATIONS = Uint8Array.from(TILES, (t) => ([1, 2] as Rotation[]).find((r) => rotateEdges(t.edges, r) === t.edges) ?? 4);

/** FITS[type * 256 + need]: one bit per rotation that satisfies the need. */
const FITS = Uint8Array.from({ length: TILES.length * 256 }, (_, i) => {
  const need = i & 255;
  let mask = 0;
  for (let rotation = 0; rotation < 4; rotation++) {
    const edges = EDGES[(i >> 8) * 4 + rotation]!;
    if ([0, 2, 4, 6].every((s) => ((need >> s) & 3) === 0 || ((need >> s) & 3) === ((edges >> s) & 3))) mask |= 1 << rotation;
  }
  return mask;
});

/** Tiles on the grid and the open cells around them. Placements can be undone in reverse order. */
export class Board {
  /** Tile type index per cell, or -1. */
  readonly tile = new Int8Array(WIDTH * WIDTH).fill(EMPTY);
  readonly rotation = new Uint8Array(WIDTH * WIDTH);
  /** What each cell's neighbors require of its sides. */
  private readonly need = new Uint8Array(WIDTH * WIDTH);
  /** Empty cells next to a tile. */
  private readonly open: number[] = [];
  private readonly history: { cell: number; openIndex: number; added: number }[] = [];

  get size(): number {
    return this.history.length;
  }

  /** Rules T2 to T4, for any rotation. The first tile may go anywhere. False for a tile, cell or rotation that does not exist. */
  canPlace(type: number, cell: number, rotation: number): boolean {
    if (!TILES[type] || !INSIDE[cell] || (rotation & 3) !== rotation || this.tile[cell] !== EMPTY) return false;
    if (this.size === 0) return true;
    return this.need[cell] !== 0 && ((FITS[type * 256 + this.need[cell]!]! >> rotation) & 1) === 1;
  }

  /** Writes every legal placement into `out` and returns how many. Rotations that look the same are listed once. */
  placements(type: number, out: number[]): number {
    const distinct = (1 << ROTATIONS[type]!) - 1;
    let count = 0;
    for (const cell of this.open) {
      const fits = FITS[type * 256 + this.need[cell]!]! & distinct;
      for (let rotation = 0; fits >> rotation; rotation++) if ((fits >> rotation) & 1) out[count++] = placement(cell, rotation);
    }
    return count;
  }

  /** Whether a drawn tile can be played at all (rule T5). */
  hasPlacement(type: number): boolean {
    return this.open.some((cell) => FITS[type * 256 + this.need[cell]!] !== 0);
  }

  place(type: number, cell: number, rotation: number): void {
    if (!this.canPlace(type, cell, rotation)) throw new Error(`illegal placement of ${TILES[type]?.id} at ${xOf(cell)},${yOf(cell)} rotation ${rotation}`);
    const openIndex = this.open.indexOf(cell);
    if (openIndex >= 0) {
      const last = this.open.pop()!;
      if (last !== cell) this.open[openIndex] = last;
    }
    this.tile[cell] = type;
    this.rotation[cell] = rotation;
    const edges = EDGES[type * 4 + rotation]!;
    let added = 0;
    for (let side = 0; side < 4; side++) {
      const neighbor = cell + STEP[side]!;
      if (INSIDE[neighbor] && this.tile[neighbor] === EMPTY && this.need[neighbor] === 0) {
        this.open.push(neighbor);
        added++;
      }
      this.need[neighbor]! |= ((edges >> (2 * side)) & 3) << (2 * (side ^ 2));
    }
    this.history.push({ cell, openIndex, added });
  }

  /** Takes back the last placement and restores everything exactly, including the order of open cells. */
  undo(): void {
    const { cell, openIndex, added } = this.history.pop()!;
    this.open.length -= added;
    for (let side = 0; side < 4; side++) this.need[cell + STEP[side]!]! &= ~(3 << (2 * (side ^ 2)));
    this.tile[cell] = EMPTY;
    this.rotation[cell] = 0;
    if (openIndex === this.open.length) this.open.push(cell);
    else if (openIndex >= 0) {
      this.open.push(this.open[openIndex]!);
      this.open[openIndex] = cell;
    }
  }
}
