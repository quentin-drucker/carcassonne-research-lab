// Reads a photo in the background. The photo never leaves the device.
import { TILES } from "../engine/tiles.ts";
import { type Cell, readBoard } from "../vision/board.ts";
import { type Photo, Pyramid, type Quad } from "../vision/image.ts";
import { type MeepleColor, findMeeples } from "../vision/meeples.ts";
import type { PlacedTile } from "./layout.ts";
import type { Seen } from "./real.ts";

/** `quads` and `unsure` belong to the tiles in the same order. */
export interface Reading extends Seen { quads: Quad[]; unsure: boolean[] }

/** Likeness below which a tile is worth a second look. */
const SURE = 0.63;

export function readPhoto(photo: Photo, colors: readonly MeepleColor[]): Reading | null {
  const pyramid = new Pyramid(photo), board = readBoard(pyramid);
  if (!board || board.cells.length < 2) return null;
  const { cells, photo: corrected } = board;
  return {
    tiles: cells.map((c: Cell): PlacedTile => ({ tile: TILES[c.best >> 2]!.id, x: c.column, y: -c.row, rotation: (c.best & 3) as PlacedTile["rotation"] })),
    // Meeples count from the corner of a square with y down, tiles from their middle with y up.
    meeples: findMeeples(corrected, cells, colors).map((m) => ({ color: m.color, x: m.x - 0.5, y: 0.5 - m.y })),
    quads: cells.map((c) => c.quad), unsure: cells.map((c) => c.scores[c.best]! < SURE),
  };
}

if (typeof document === "undefined" && typeof postMessage === "function") onmessage = (e: MessageEvent<{ photo: Photo; colors: MeepleColor[] }>) => postMessage(readPhoto(e.data.photo, e.data.colors));
