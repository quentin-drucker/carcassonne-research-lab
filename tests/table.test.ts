import assert from "node:assert/strict";
import { test } from "node:test";
import { pick, legalMoves } from "../src/agents/agent.ts";
import { seededRandom } from "../src/engine/random.ts";
import { START_TILE, TILES } from "../src/engine/tiles.ts";
import { gameAt, lastStep } from "../src/viewer/replay.ts";
import { type Saved, Table, restore } from "../src/viewer/table.ts";

/** Plays a whole game. The person's seat chooses at random. */
function whole(saved: Saved): Table {
  const table = new Table(saved), random = seededRandom(saved.seed, "person");
  while (table.tile !== null) table.play(table.yours ? pick(legalMoves(table.position()), random) : table.think());
  return table;
}

test("a live game uses every tile once, gives each seat its turn, and can be watched again", () => {
  for (const seats of [[null, "greedy"], ["greedy", null, "random"], ["random", "random", "random", null], [null, "greedy", "random", "greedy", "random"]]) {
    const { record, game, saved } = whole({ seats, seed: 7, moves: [] });
    const used = record.turns.flatMap((t) => [...t.discarded, t.tile]);
    assert.equal(used.length, 71);
    for (const t of TILES) assert.equal(used.filter((u) => u === t.id).length, t.count - (t.id === START_TILE ? 1 : 0), t.id);
    record.turns.forEach((t, i) => assert.equal(t.player, i % seats.length));
    assert.equal(record.agents.findIndex((a) => a.name === "you"), seats.indexOf(null));
    const last = gameAt(record, record.turns.length);
    assert.deepEqual([last.scores, last.supply], [game.scores, game.supply]);
    assert.ok(gameAt(record, lastStep(record)).final);
    assert.deepEqual(new Table(saved).record, record);
  }
});

test("a saved game continues exactly where it stopped, and the computer's move depends only on it", () => {
  const full = whole({ seats: [null, "greedy"], seed: 3, moves: [] }), half = JSON.stringify({ ...full.saved, moves: full.saved.moves.slice(0, 31) });
  const again = restore(half)!;
  assert.equal(again.record.turns.length, 31);
  assert.deepEqual(again.think(), full.saved.moves[31]);
});

test("damaged or illegal saved games are refused", () => {
  for (const text of [null, "", "{", "{}", '{"seats":[null,"nobody"],"seed":1,"moves":[]}', '{"seats":[null,"greedy"],"seed":1,"moves":[{"cell":0,"rotation":0,"claim":-1}]}']) assert.equal(restore(text), null, String(text));
});

test("looking at a place changes nothing, and an illegal move leaves the game playable", () => {
  const table = new Table({ seats: [null, "greedy"], seed: 5, moves: [] }), before = JSON.stringify([table.record, table.game.scores, table.game.land.cells]);
  for (const [cell, rotations] of table.places()) for (const r of rotations) assert.ok(table.trial(cell, r).spots.length > 0);
  assert.equal(JSON.stringify([table.record, table.game.scores, table.game.land.cells]), before);
  const [cell, [rotation]] = [...table.places()][0]! as [number, [0]];
  assert.throws(() => table.play({ cell, rotation, claim: 0 }));
  assert.equal(JSON.stringify([table.record, table.game.scores, table.game.land.cells]), before);
  table.play({ cell, rotation, claim: -1 });
  assert.equal(table.record.turns.length, 1);
});
