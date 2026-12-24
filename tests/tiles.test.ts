import assert from "node:assert/strict";
import { test } from "node:test";
import { fieldsFromDrawing } from "../scripts/tile-geometry.ts";
import { SIDES, START_TILE, TILES, rotateEdges, tileType, type Rotation } from "../src/engine/tiles.ts";

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

test("totals match the published tile set", () => {
  assert.equal(TILES.length, 24);
  assert.equal(new Set(TILES.map((t) => t.id)).size, 24);
  assert.equal(sum(TILES.map((t) => t.count)), 72);
  assert.equal(sum(TILES.filter((t) => t.monastery).map((t) => t.count)), 6);
  assert.equal(sum(TILES.map((t) => t.count * sum(t.cities.map((c) => c.pennants)))), 10);
  assert.equal(tileType(START_TILE).count, 4);
});

test("tiles by number of road and city sides match the second source", () => {
  const counts: Record<string, number> = {};
  for (const t of TILES) {
    const key = `${t.edges.split("r").length - 1}r${t.edges.split("c").length - 1}c`;
    counts[key] = (counts[key] ?? 0) + t.count;
  }
  assert.deepEqual(counts, {
    "0r0c": 4, "0r1c": 5, "0r2c": 13, "0r3c": 4, "0r4c": 1, "1r0c": 2, "1r3c": 3,
    "2r0c": 17, "2r1c": 10, "2r2c": 5, "3r0c": 4, "3r1c": 3, "4r0c": 1,
  });
});

for (const tile of TILES) {
  test(`${tile.id}: segments agree with the edges`, () => {
    const from = (letter: string) => SIDES.filter((_, i) => tile.edges[i] === letter);
    const order = (sides: string[]) => sides.sort((a, b) => SIDES.indexOf(a as never) - SIDES.indexOf(b as never));
    assert.deepEqual(order(tile.cities.flatMap((c) => c.sides)), from("c"));
    assert.deepEqual(order(tile.roads.flatMap((r) => r.sides)), from("r"));
    const openPorts = [0, 1, 2, 3, 4, 5, 6, 7].filter((p) => tile.edges[p >> 1] !== "c");
    assert.deepEqual(tile.fields.flatMap((f) => f.ports).sort(), openPorts);
  });

  test(`${tile.id}: fields agree with the drawing`, () => {
    const byPort = (fields: typeof tile.fields) => [...fields].sort((a, b) => a.ports[0]! - b.ports[0]!);
    assert.deepEqual(byPort(tile.fields), byPort(fieldsFromDrawing(tile)));
  });
}

test("rotation is clockwise", () => {
  assert.equal(rotateEdges("crff", 0), "crff");
  assert.equal(rotateEdges("crff", 1), "fcrf");
  assert.equal(rotateEdges("crff", 3), "rffc");
  for (const r of [0, 1, 2, 3] as Rotation[]) assert.equal(rotateEdges(rotateEdges("crff", r), ((4 - r) % 4) as Rotation), "crff");
});
