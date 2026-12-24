import assert from "node:assert/strict";
import { test } from "node:test";
import type { Agent } from "../src/agents/agent.ts";
import { type Judgment, judge, worths } from "../src/agents/judgment.ts";
import { think, quickMove, rankedMoves } from "../src/agents/lookahead.ts";
import { random } from "../src/agents/random.ts";
import { greedy } from "../src/agents/strategies.ts";
import { xOf, yOf } from "../src/engine/board.ts";
import { seededRandom } from "../src/engine/random.ts";
import { simulate } from "../src/experiments/play.ts";
import { canonicalJson } from "../src/formats/canonical.ts";
import { featureStates, turnState } from "../src/formats/state.ts";

const FULL: Judgment = { promise: 1.1, gap: 14, place: 7, meeple: 8, further: 0.9, back: 0.5, field: 0.4, rival: 1 };
const NOTHING: Judgment = { promise: 0, gap: 14, place: 7, meeple: 0, further: 1, back: 0, field: 0, rival: 1 };
const near = (a: number, b: number, what = "") => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b} ${what}`);

test("position worth equals a recount from the standard list of features", () => {
  let fields = 0;
  for (let deck = 0; deck < 25; deck++) simulate([greedy, random, greedy], { tiles: deck, agents: [1, 2, 3] }, (game, { deckLeft }) => {
    const { land } = game, all = land.cells.flatMap((_, i) => land.segmentsOf(i)), close = deckLeft / (deckLeft + FULL.gap), fill = deckLeft / (deckLeft + FULL.place), free = (FULL.meeple * (deckLeft / 3)) / 35.5;
    const expected = game.scores.map((score, seat) => score + Array.from({ length: game.supply[seat]! }, (_, i) => free * FULL.further ** i).reduce((a, b) => a + b, 0));
    for (const f of featureStates(land, 3)) {
      const most = Math.max(...f.meeples);
      if (!most) continue;
      const s = all.find((q) => xOf(land.cell(q)) === f.x && yOf(land.cell(q)) === f.y && land.segmentName(q) === f.segment)!;
      const chance = f.kind === "monastery" ? fill ** (9 - f.tiles) : f.kind === "field" ? 0 : close ** land.openEnds(s);
      const now = { monastery: f.tiles, city: f.tiles + f.pennants, road: f.tiles, field: 3 * f.completedCities }[f.kind], then = { monastery: 9, city: 2 * now, road: now, field: now }[f.kind];
      if (f.kind === "field" && f.completedCities) fields++;
      f.meeples.forEach((n, p) => { if (n === most) expected[p]! += now + FULL.promise * chance * (then - now); if (n) expected[p]! += FULL.back * chance * free * n; });
    }
    const got = [...worths(game, deckLeft, { ...FULL, field: 0 })].slice(0, 3);
    got.forEach((v, p) => near(v, expected[p]!, `deck ${deck}, turn ${game.turn}, seat ${p}`));
  });
  assert.ok(fields > 50);
});

test("with every extra switched off, a position is worth its final score", () => {
  for (let deck = 0; deck < 10; deck++) simulate([greedy, random], { tiles: deck, agents: [1, 2] }, (game, { deckLeft }) => {
    const now = judge(game, 0, deckLeft, NOTHING);
    game.finishGame(); near(now, game.scores[0]! - game.scores[1]!); game.undo();
  });
});

test("thinking leaves no trace, meets no more tiles than are left, and prefers what wins in the futures it tried", () => {
  const spy: Agent = { ...greedy, choose(p, rng) {
    const left = p.unseen.reduce((a, b) => a + b, 0);
    if (p.game.turn % 11 === 0 || left < 2) {
      const before = canonicalJson(turnState(p.game, left)), unseen = [...p.unseen];
      const list = think(p, FULL, { moves: 4, futures: 2, turns: 5 }, seededRandom(p.game.turn, "think"));
      assert.equal(canonicalJson(turnState(p.game, left)), before);
      assert.deepEqual(p.unseen, unseen);
      assert.deepEqual(think(p, FULL, { moves: 4, futures: 2, turns: 5 }, seededRandom(p.game.turn, "think")), list);
      assert.ok(list.length <= 4 && list[0]!.futures >= list.at(-1)!.futures);
      if (!left) near(list[0]!.value, Math.max(...rankedMoves(p, FULL, rng).map((m) => m.value)));
    }
    return greedy.choose(p, rng);
  } };
  simulate([spy, spy, spy], { tiles: 4, agents: [1, 2, 3] });
});

test("a quick choice is one of the best-ranked moves", () => {
  const spy: Agent = { ...greedy, choose(p, rng) {
    const left = p.unseen.reduce((a, b) => a + b, 0), all = rankedMoves(p, FULL, rng), best = all.filter((m) => m.value > all[0]!.value - 1e-9).map((m) => JSON.stringify(m.move));
    assert.ok(best.includes(JSON.stringify(quickMove(p, left, FULL, rng))));
    return greedy.choose(p, rng);
  } };
  simulate([spy, spy], { tiles: 9, agents: [1, 2] });
});
