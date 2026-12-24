import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { cellOf } from "../src/engine/board.ts";
import { Game, NO_MEEPLE, winShares } from "../src/engine/game.ts";
import { seededRandom } from "../src/engine/random.ts";
import { START_TILE, TILES, segments, tileType } from "../src/engine/tiles.ts";
import { forecast, oneFuture } from "../src/evaluation/futures.ts";
import { type TablePosition, rebuild } from "../src/evaluation/position.ts";
import type { GameRecord } from "../src/formats/record.ts";
import { featureStates, turnState } from "../src/formats/state.ts";

const record = JSON.parse(readFileSync("data/replays/experts-4.json", "utf8")) as GameRecord;

/** The recorded game after some turns, and the same position as someone at the table sees it. */
function at(turns: number): { game: Game; seen: TablePosition } {
  const game = new Game(record.agents.length);
  for (const t of record.turns.slice(0, turns)) {
    const type = tileType(t.tile);
    game.place(TILES.indexOf(type), cellOf(t.x, t.y), t.rotation);
    game.finishTurn(t.meeple === null ? NO_MEEPLE : (game.land.cells.length - 1) * 8 + segments(type).indexOf(t.meeple));
  }
  const { tiles, meeples } = turnState(game, 0);
  return { game, seen: { scores: [...game.scores], next: game.player, tiles, meeples } };
}
const quarter = <T extends { x: number; y: number }>(p: T): T => ({ ...p, x: p.y, y: -p.x });
/** What does not depend on where the board lies: the features with their meeples, by player. */
const essence = (game: Game, seatOf: number[]) => featureStates(game.land, seatOf.length)
  .map((f) => [f.kind, f.tiles, f.pennants, f.complete, f.completedCities, ...seatOf.map((s) => f.meeples[s])].join()).sort();

test("a position is rebuilt from the table alone, however the board lies", () => {
  for (const turns of [0, 1, 17, 40, 71]) {
    const { game, seen } = at(turns), same = seen.scores.map((_, p) => p);
    let view: TablePosition = { ...seen, tiles: seen.tiles.map((t) => ({ ...t, x: t.x + 9, y: t.y - 4 })).reverse(), meeples: seen.meeples.map((m) => ({ ...m, x: m.x + 9, y: m.y - 4 })) };
    for (let q = 0; q < 4; q++) {
      const { game: again, seatOf, unseen } = rebuild(view);
      assert.deepEqual(essence(again, seatOf), essence(game, same));
      assert.deepEqual(seatOf.map((s) => [again.scores[s], again.supply[s]]), same.map((s) => [game.scores[s], game.supply[s]]));
      assert.equal(again.player, seatOf[seen.next]);
      assert.equal(unseen.reduce((a, b) => a + b), 71 - turns);
      view = { ...view, tiles: view.tiles.map((t) => ({ ...quarter(t), rotation: (t.rotation + 1) & 3 })), meeples: view.meeples.map(quarter) };
    }
  }
});

test("whoever is next, scores and meeples stay with their players", () => {
  const { seen } = at(30);
  for (let next = 0; next < 4; next++) {
    const { game, seatOf } = rebuild({ ...seen, next });
    assert.equal(game.player, seatOf[next]);
    assert.deepEqual(seatOf.map((s) => game.scores[s]), seen.scores);
    assert.deepEqual(seatOf.map((s) => 7 - game.supply[s]!), seen.scores.map((_, p) => seen.meeples.filter((m) => m.player === p).length));
  }
});

test("a finished board has one forecast: its final scores", () => {
  const { seen } = at(71), table = rebuild(seen), { players, now } = forecast(table, [oneFuture(table, seededRandom(1, "future"))]);
  assert.deepEqual(now, record.finalScores);
  assert.deepEqual(players.map((p) => p.points), record.finalScores);
  assert.deepEqual(players.map((p) => p.win), winShares(record.finalScores));
});

test("playing futures leaves the position as it was, and win chances add up to 1", () => {
  const table = rebuild(at(50).seen), before = turnState(table.game, 0), random = seededRandom(2, "future");
  const { players } = forecast(table, Array.from({ length: 5 }, () => oneFuture(table, random)));
  assert.deepEqual(turnState(table.game, 0), before);
  assert.ok(Math.abs(players.reduce((sum, p) => sum + p.win, 0) - 1) < 1e-9);
  assert.ok(players.every((p) => p.low <= p.points && p.points <= p.high));
});

test("positions that cannot be right are refused with a reason", () => {
  const { seen } = at(20), [first] = seen.tiles, bad = (change: Partial<TablePosition>, reason: RegExp) => assert.throws(() => rebuild({ ...seen, ...change }), reason);
  bad({ tiles: seen.tiles.filter((t) => t.tile !== START_TILE) }, /starting tile/);
  bad({ tiles: [...seen.tiles, { ...first!, x: 40 }] }, /does not fit|more tiles/);
  bad({ tiles: [...seen.tiles, first!] }, /two tiles|more tiles/);
  bad({ tiles: seen.tiles.map((t) => (t.tile === START_TILE ? t : { ...t, rotation: (t.rotation + 1) & 3 })) }, /does not fit/);
  bad({ meeples: [{ x: 60, y: 0, segment: "f0", player: 0 }] }, /no tile/);
  bad({ meeples: [seen.meeples[0]!, seen.meeples[0]!] }, /share one place/);
  bad({ meeples: [{ ...seen.meeples[0]!, segment: "z9" }] }, /has no place/);
  bad({ meeples: [{ ...seen.meeples[0]!, player: 7 }] }, /nobody/);
  bad({ next: 4 }, /next player/);
  bad({ scores: [0, 1.5, 0, 0] }, /whole number/);
  const { game } = at(20), done = featureStates(game.land).find((f) => f.complete);
  if (done) bad({ meeples: [{ x: done.x, y: done.y, segment: done.segment, player: 0 }] }, /finished/);
});
