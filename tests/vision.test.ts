// Reads boards painted from the stored tile looks. Real photos show the publisher's artwork, so they stay out of the repository.
import assert from "node:assert/strict";
import { test } from "node:test";
import { TILES } from "../src/engine/tiles.ts";
import { SIZE, VIEWS } from "../src/vision/board.ts";
import { type Photo, type Point, fit, through } from "../src/vision/image.ts";
import type { MeepleColor } from "../src/vision/meeples.ts";
import { DIORAMA } from "../src/viewer/diorama.ts";
import { readPhoto } from "../src/viewer/reader.ts";
import { fromPhoto, newGame } from "../src/viewer/real.ts";

const WOOD: Record<MeepleColor, number[]> = { red: [0.7, 0.03, 0.06], yellow: [0.92, 0.6, 0.03], green: [0.05, 0.33, 0.12], blue: [0.15, 0.33, 0.6], black: [0.01, 0.01, 0.01] };
const people: { x: number; y: number; color: MeepleColor }[] = [{ x: -1, y: 0, color: "red" }, { x: 0, y: 1, color: "blue" }, { x: 1, y: -1, color: "yellow" }];

/** A photo from a slight angle under a yellowish lamp, with a gray speckled table around the board. */
function paint(tiles = DIORAMA.tiles): Photo {
  const width = 760, height = 720, data = new Uint8ClampedArray(width * height * 4);
  const to: Point[] = [{ x: 110, y: 90 }, { x: 640, y: 110 }, { x: 660, y: 640 }, { x: 80, y: 610 }], from: Point[] = [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 3 }, { x: 0, y: 3 }];
  const west = Math.min(...tiles.map((t) => t.x)), north = Math.max(...tiles.map((t) => t.y)), back = fit(to, from), at = new Map(tiles.map((t) => [`${t.x - west},${north - t.y}`, t]));
  for (let y = 0, o = 0; y < height; y++) for (let x = 0; x < width; x++, o += 4) {
    const p = through(back, x, y), column = Math.floor(p.x), row = Math.floor(p.y), t = at.get(`${column},${row}`), speck = ((x * 7919 + y * 104729) % 17) / 170;
    let color = [0.27 + speck, 0.26 + speck, 0.27 + speck];
    if (t) { const i = (Math.floor((p.y - row) * SIZE) * SIZE + Math.floor((p.x - column) * SIZE)) * 3, look = VIEWS[TILES.findIndex((q) => q.id === t.tile) * 4 + t.rotation]!; color = [look[i]!, look[i + 1]!, look[i + 2]!]; }
    const meeple = people.find((m) => Math.hypot(p.x - (m.x - west + 0.5), p.y - (north - m.y + 0.5)) < 0.17);
    if (meeple) color = WOOD[meeple.color];
    data.set([color[0]! * 235, color[1]! * 215, color[2]! * 175, 255], o);
  }
  return { width, height, data };
}

test("a photo of a board gives its tiles, turns and meeples", () => {
  const reading = readPhoto(paint(), ["red", "yellow", "blue"])!, { game, same } = fromPhoto({ ...newGame(["red", "yellow", "blue"]), tiles: [] }, reading);
  assert.equal(same, false);
  assert.equal(game.tiles.length, DIORAMA.tiles.length);
  const west = Math.min(...DIORAMA.tiles.map((t) => t.x)) - Math.min(...game.tiles.map((t) => t.x)), north = Math.max(...DIORAMA.tiles.map((t) => t.y)) - Math.max(...game.tiles.map((t) => t.y));
  const edges = (t: { tile: string; rotation: number }) => { const e = TILES.find((q) => q.id === t.tile)!.edges; return e.slice(4 - t.rotation) + e.slice(0, 4 - t.rotation); };
  for (const t of DIORAMA.tiles) { const read = game.tiles.find((g) => g.x + west === t.x && g.y + north === t.y)!; assert.equal(read.tile, t.tile); assert.equal(edges(read), edges(t)); }
  assert.deepEqual(reading.meeples.map((m) => m.color).sort(), ["blue", "red", "yellow"]);
  for (const m of people) assert.ok(reading.meeples.some((r) => r.color === m.color && Math.hypot(r.x + west - m.x, r.y + north - m.y) < 0.2), `${m.color} is in its place`);
});

test("a bare table has no board", () => {
  const { width, height } = paint(), data = Uint8ClampedArray.from({ length: width * height * 4 }, (_, i) => 60 + ((i * 7919) % 23));
  assert.equal(readPhoto({ width, height, data }, ["red"]), null);
});
