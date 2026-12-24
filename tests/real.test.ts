// Following a real game: the state a person edits by hand or from photos.
import assert from "node:assert/strict";
import { test } from "node:test";
import { type Real, align, claimable, fromPhoto, left, newGame, placesFor, playTurn, problem, putMeeple, putTile, restoreReal, shieldTwin, takeTile, turnsAt } from "../src/viewer/real.ts";

const start = newGame(["red", "blue"]);

test("a turn closes a city, pays its owner and brings the meeple back", () => {
  // The starting tile has its city to the north.
  const one = playTurn(start, { tile: "city-cap", x: 0, y: 1, rotation: 2 }, null);
  assert.deepEqual([one.scores, one.next, one.tiles.length], [[0, 0], 1, 2]);
  const cap = { tile: "city-cap", x: 0, y: 1, rotation: 2 } as const;
  const two = playTurn(start, cap, "c0");
  assert.deepEqual([two.scores, two.meeples], [[4, 0], []]);
  assert.equal(playTurn({ ...start, next: 1 }, cap, "c0").scores[1], 4, "it pays whoever is next");
});

test("a meeple on something open stays, and nobody else may join it", () => {
  const one = playTurn(start, { tile: "road-straight", x: 1, y: 0, rotation: 1 }, "r0");
  assert.deepEqual(one.meeples, [{ x: 1, y: 0, segment: "r0", player: 0 }]);
  assert.ok(!claimable(one, { tile: "road-straight", x: 2, y: 0, rotation: 1 }).includes("r0"));
});

test("places and turns follow the sides of the tiles", () => {
  assert.deepEqual(turnsAt(start, "city-cap", 0, 1), [2]);
  assert.ok(placesFor(start, "road-crossing").every((p) => p.y === 0));
  assert.equal(left(start, "city-cap-road-straight"), 3);
});

test("tiles can be replaced, given a shield and removed, and mistakes are named", () => {
  const more = putMeeple(putTile(start, { tile: "city-corner", x: 0, y: 1, rotation: 2 }), 0, 1, "c0", 1), shield = shieldTwin("city-corner")!;
  assert.equal(problem(more), null);
  assert.equal(shieldTwin(shield), "city-corner");
  const with_ = putTile(more, { tile: shield, x: 0, y: 1, rotation: 2 });
  assert.equal(with_.meeples.length, 1, "the meeple stays when only the shield changes");
  assert.match(problem(putTile(more, { tile: "monastery", x: 0, y: 1, rotation: 0 }))!.text, /do not match/);
  assert.deepEqual(takeTile(more, 0, 1).meeples, []);
  assert.match(problem(takeTile(more, 0, 0))!.text, /starting tile/);
  assert.match(problem(putMeeple(putTile(start, { tile: "city-cap", x: 0, y: 1, rotation: 2 }), 0, 1, "c0", 0))!.text, /finished/);
});

test("a second photo from the other side adds new tiles and keeps corrections", () => {
  const game: Real = { ...start, scores: [7, 3], tiles: [...start.tiles, { tile: "road-curve", x: 1, y: 0, rotation: 0 }, { tile: "monastery", x: 0, y: -1, rotation: 0 }, { tile: "city-corner-pennant", x: 0, y: 1, rotation: 2 }] };
  assert.equal(problem(game), null);
  const all = [...game.tiles.map((t) => (t.tile === "city-corner-pennant" ? { ...t, tile: "city-corner" } : t)), { tile: "city-cap", x: 1, y: 1, rotation: 3 } as const];
  // The same table seen from the opposite chair, with squares counted from somewhere else.
  const seen = { tiles: all.map((t) => ({ ...t, x: 5 - t.x, y: 9 - t.y, rotation: ((t.rotation + 2) & 3) as 0 | 1 | 2 | 3 })), meeples: [{ x: 5, y: 10, color: "blue" as const }] };
  assert.deepEqual(align(game, seen), { turns: 2, dx: 5, dy: 9 });
  const { game: next, added, same } = fromPhoto(game, seen);
  assert.ok(same);
  assert.deepEqual(added, [{ tile: "city-cap", x: 1, y: 1, rotation: 3 }]);
  assert.ok(next.tiles.some((t) => t.tile === "city-corner-pennant"), "the shield you added stays");
  assert.deepEqual(next.meeples, [{ x: 0, y: -1, segment: "m", player: 1 }]);
  assert.deepEqual(next.scores, [7, 3]);
});

test("a stored game comes back, and anything else is ignored", () => {
  assert.deepEqual(restoreReal(JSON.stringify(start)), start);
  for (const bad of [null, "", "{}", JSON.stringify({ ...start, next: 5 }), JSON.stringify({ ...start, tiles: [{ tile: "dragon", x: 0, y: 0, rotation: 0 }] })]) assert.equal(restoreReal(bad), null);
});
