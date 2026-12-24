// Advice for a real game: the best turns, in the coordinates of the table.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Agent } from "../src/agents/agent.ts";
import { think } from "../src/agents/lookahead.ts";
import { greedy } from "../src/agents/strategies.ts";
import { TUNED } from "../src/agents/thinkers.ts";
import { seededRandom } from "../src/engine/random.ts";
import { rebuild } from "../src/evaluation/position.ts";
import { STRONGEST, type Style, advise } from "../src/evaluation/advice.ts";
import { playGame, simulate } from "../src/experiments/play.ts";
import type { PlacedTile } from "../src/viewer/layout.ts";
import { type Real, claimable, newGame, placesFor, playTurn, problem, turnsAt } from "../src/viewer/real.ts";

const quick: Style = { ...STRONGEST, thinking: "quick" }, start = newGame(["red", "blue"]);
const turned = (game: Real, q: number): Real => {
  const at = (x: number, y: number) => { for (let i = 0; i < q; i++) [x, y] = [y, -x]; return { x: x + 3, y: y - 8 }; };
  return { ...game, tiles: game.tiles.map((t) => ({ ...t, ...at(t.x, t.y), rotation: ((t.rotation + q) & 3) as 0 })), meeples: game.meeples.map((m) => ({ ...m, ...at(m.x, m.y) })) };
};

/** Final score of the next player, less the best other one, if a turn ends the game. */
const ending = (game: Real, t: PlacedTile, segment: string | null) => {
  const { game: end, seatOf } = rebuild(playTurn(game, t, segment));
  end.finishGame();
  const mine = seatOf[game.next]!;
  return end.scores[mine]! - Math.max(...end.scores.filter((_, i) => i !== mine));
};

test("with the last tile, no legal turn ends better than the advice, whichever way the board lies", () => {
  for (const deck of [12, 13, 14]) {
    let game = start;
    const { turns } = playGame([greedy, greedy], { tiles: deck, agents: [1, 2] }), last = turns.at(-1)!.tile;
    for (const t of turns.slice(0, -1)) game = playTurn(game, { tile: t.tile, x: t.x, y: t.y, rotation: t.rotation as 0 }, t.meeple);
    for (const q of [0, 1, 2, 3]) {
      const board = turned(game, q), { segment, behind, ...best } = advise(board, last, STRONGEST).turns[0]!;
      const every = placesFor(board, last).flatMap(({ x, y }) => turnsAt(board, last, x, y).flatMap((rotation) => { const t = { tile: last, x, y, rotation }; return [null, ...claimable(board, t)].map((s) => ending(board, t, s)); }));
      assert.ok(every.length > 5);
      assert.equal(ending(board, { tile: last, ...best }, segment), Math.max(...every), `deck ${deck}, ${q} quarters`);
    }
  }
});

test("a city that can be finished now is finished", () => {
  const cap = advise(start, "city-cap", STRONGEST).turns[0]!;
  assert.deepEqual([cap.x, cap.y, cap.rotation, cap.segment], [0, 1, 2, "c0"]);
});

test("advice during a whole game is legal, repeatable, in order and changes nothing", () => {
  for (const players of [["red", "blue"], ["red", "blue", "yellow", "black", "green"]] as Real["players"][]) {
    let game = newGame(players);
    for (const [i, t] of playGame(players.map(() => greedy), { tiles: 5, agents: players.map((_, k) => k) }).turns.entries()) {
      if (i % 6 === 0) {
        const board = turned(game, i / 6 & 3), before = JSON.stringify(board), { turns } = advise(board, t.tile, quick);
        assert.equal(JSON.stringify(board), before);
        assert.deepEqual(advise(board, t.tile, quick).turns, turns);
        assert.ok(turns.length && turns[0]!.behind === 0 && turns.every((a, k) => a.behind >= (turns[k - 1]?.behind ?? 0)));
        for (const { segment, behind, ...at } of turns) {
          assert.ok(segment === null || claimable(board, { tile: t.tile, ...at }).includes(segment));
          assert.equal(problem(playTurn(board, { tile: t.tile, ...at }, segment)), null);
        }
      }
      game = playTurn(game, { tile: t.tile, x: t.x, y: t.y, rotation: t.rotation as 0 }, t.meeple);
    }
  }
});

test("the settings change what counts", () => {
  const record = playGame([greedy, greedy], { tiles: 3, agents: [1, 2] });
  let differ = 0, game = start;
  for (const t of record.turns.slice(0, 40)) {
    const pick = (s: Partial<Style>) => JSON.stringify(advise(game, t.tile, { ...quick, ...s }).turns[0]), normal = pick({});
    if (game.tiles.length % 4 === 0) for (const s of [{ rivals: "off" }, { meeples: "off" }, { promises: "off" }] as const) if (pick(s) !== normal) differ++;
    game = playTurn(game, { tile: t.tile, x: t.x, y: t.y, rotation: t.rotation as 0 }, t.meeple);
  }
  assert.ok(differ >= 5, `${differ} changes`);
});

test("a tile that is used up gets no advice", () => {
  const game = playTurn(start, { tile: "monastery-road", x: 0, y: -1, rotation: 0 }, null);
  const one = playTurn(game, { tile: "monastery-road", x: 1, y: -1, rotation: 0 }, null);
  assert.throws(() => advise(one, "monastery-road", quick), /all tiles/);
});

test("finalists meet the same futures, at least four rounds of them", () => {
  let seen = 0;
  const spy: Agent = { ...greedy, choose(p, rng) {
    const list = think(p, TUNED, { moves: 6, futures: 2, turns: 3, finalists: 3 }, seededRandom(1, "f")), final = list.slice(0, 3);
    if (p.game.turn < 60 && list.length > 1) { seen++; assert.ok(final.every((c) => c.futures === final[0]!.futures && c.futures >= 30), JSON.stringify(final)); }
    return greedy.choose(p, rng);
  } };
  simulate([spy, spy], { tiles: 8, agents: [1, 2] });
  assert.ok(seen > 40);
});
