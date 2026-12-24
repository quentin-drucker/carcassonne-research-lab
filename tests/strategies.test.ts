import assert from "node:assert/strict";
import { test } from "node:test";
import { type Agent, legalMoves, pick } from "../src/agents/agent.ts";
import { type Weights, bestMoves, closingChance, promises, valueFor } from "../src/agents/heuristic.ts";
import { random } from "../src/agents/random.ts";
import { balanced, blocker, builder, greedy, saver } from "../src/agents/strategies.ts";
import { cellOf } from "../src/engine/board.ts";
import { Game, NO_MEEPLE } from "../src/engine/game.ts";
import { TILES } from "../src/engine/tiles.ts";
import { canonicalJson } from "../src/formats/canonical.ts";
import { featureStates, turnState } from "../src/formats/state.ts";
import { simulate } from "../src/experiments/play.ts";
import { type Behavior, behavior, mean } from "../scripts/agent-behavior.ts";

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const tile = (id: string) => TILES.findIndex((t) => t.id === id);

/** Plays a tile and claims the segment with this name. */
function turn(game: Game, id: string, x: number, y: number, rotation: number, claim?: string): void {
  game.place(tile(id), cellOf(x, y), rotation);
  const segment = claim ? game.land.segmentsOf(game.land.cells.length - 1).find((s) => game.land.segmentName(s) === claim)! : NO_MEEPLE;
  game.finishTurn(segment);
}

/** Seat 0 holds a city of two tiles with one gap. Seat 1 holds a monastery with one neighbor. */
function example(): Game {
  const game = new Game(2); // The starting tile has a city to the north and a road from east to west.
  turn(game, "city-corner", 0, 1, 2, "c0"); // Its city now faces south and west or east.
  turn(game, "monastery", 0, -1, 0, "m");
  return game;
}

test("the chance to close gaps falls with more gaps and fewer tiles", () => {
  assert.equal(closingChance(0, 0), 1);
  assert.equal(closingChance(1, 0), 0);
  assert.equal(closingChance(1, 12), 0.5);
  assert.equal(closingChance(3, 12), 0.125);
  assert.ok(closingChance(2, 50) > closingChance(2, 20));
});

test("position values match a position worked out by hand", () => {
  const game = example();
  // City: 2 tiles, 1 gap, so 2 more points at chance 1/2. Monastery: 7 cells missing count as 4 gaps, so 7 points at 1/16.
  const [city, monastery] = promises(game, 12);
  near(city!, 1); near(monastery!, 7 / 16);
  const value = (seat: number, change: Partial<Weights>) => valueFor(game, seat, 12, { promise: 0, meeple: 0, rival: 0, ...change });
  near(value(0, {}), 2); near(value(1, {}), 2);
  near(value(0, { promise: 2 }), 4);
  near(value(1, { rival: 1 }), 0);
  near(value(0, { meeple: 71 / 12 }), 2 + 6); // Six free meeples, worth one point each with 12 of 71 tiles left.
  near(value(0, { promise: 1, rival: 0.5 }), 3 - (2 + 7 / 16) / 2);
});

test("only the strongest opponent counts", () => {
  const game = new Game(3);
  turn(game, "city-corner", 0, 1, 2, "c0");
  turn(game, "monastery", 0, -1, 0, "m");
  turn(game, "road-straight", 1, 0, 1, "r0");
  // If the game ended now: 2, then 1 for each monastery tile (itself, the start and the road tile), then 2.
  near(valueFor(game, 0, 12, { promise: 0, meeple: 0, rival: 1 }), 2 - 3);
  near(valueFor(game, 1, 12, { promise: 0, meeple: 0, rival: 1 }), 3 - 2);
});

test("promises equal a recount from the standard list of features, with majorities, ties and pennants", () => {
  let ties = 0, majorities = 0, pairs = 0, pennants = 0;
  for (let deck = 0; deck < 40; deck++) simulate([random, random, random], { tiles: deck, agents: [1, 2, 3] }, (game, { deckLeft }) => {
    const { land } = game, expected = [0, 0, 0];
    for (const f of featureStates(land, 3)) {
      const most = Math.max(...f.meeples);
      if (!most || (f.kind !== "city" && f.kind !== "monastery")) continue;
      const turnOf = land.cells.indexOf(cellOf(f.x, f.y));
      const segment = land.segmentsOf(turnOf).find((s) => land.segmentName(s) === f.segment)!;
      const gain = f.kind === "city" ? (f.tiles + f.pennants) * (deckLeft / (deckLeft + 12)) ** land.openEnds(segment) : (9 - f.tiles) * (deckLeft / (deckLeft + 12)) ** Math.ceil((9 - f.tiles) / 2);
      f.meeples.forEach((n, seat) => { if (n === most) expected[seat]! += gain; });
      if (f.meeples.filter((n) => n === most).length > 1) ties++;
      if (f.meeples.some((n) => n > 0 && n < most)) majorities++;
      if (most > 1) pairs++;
      if (f.pennants) pennants++;
    }
    promises(game, deckLeft).forEach((value, seat) => near(value, expected[seat]!));
  });
  assert.ok(ties && majorities && pairs && pennants, `${ties} ${majorities} ${pairs} ${pennants}`);
});

test("the chosen moves are exactly the best of all legal ones, and the board is left as it was", () => {
  const all: Weights[] = [{ promise: 0, meeple: 0, rival: 0 }, { promise: 1, meeple: 5, rival: 1 }];
  let checked = 0;
  const checker: Agent = {
    name: "checker", version: 1,
    choose(p, rng) {
      const { game } = p, seat = game.player, left = p.unseen.reduce((a, b) => a + b, 0);
      if (rng() < 0.12) for (const weights of all) {
        const before = canonicalJson(turnState(game, 0));
        const values = legalMoves(p).map((m) => {
          game.place(p.tile, m.cell, m.rotation); game.finishTurn(m.claim);
          const value = valueFor(game, seat, left, weights);
          game.undo(); game.undo();
          return { m, value };
        });
        const top = Math.max(...values.map((v) => v.value));
        assert.deepEqual(bestMoves(p, weights), values.filter((v) => v.value > top - 1e-9).map((v) => v.m));
        assert.equal(canonicalJson(turnState(game, 0)), before);
        checked++;
      }
      return pick(legalMoves(p), rng);
    },
  };
  for (const players of [2, 3, 5]) simulate(Array(players).fill(checker), { tiles: players, agents: Array.from({ length: players }, (_, i) => i) });
  assert.ok(checked > 20);
});

const DECKS = Array.from({ length: 50 }, (_, i) => 910_000 + i);
const rows = (agent: Agent, opponent: Agent, decks = DECKS) => decks.map((d) => behavior(agent, opponent, d));

test("every strategy beats random", () => {
  for (const agent of [greedy, saver, builder, blocker, balanced]) assert.ok(mean(rows(agent, random, DECKS.slice(0, 10)).map((r) => r.wins))[0] > 0.95, agent.name);
});

test("each strategy differs from greedy in the way its name says", () => {
  const reference = rows(greedy, greedy);
  /** The difference from greedy on the same decks must be larger than its 95% margin. */
  const more = (agent: Agent, key: keyof Behavior, sign = 1) => {
    const [difference, margin] = mean(rows(agent, greedy).map((r, i) => sign * (r[key] - reference[i]![key])));
    assert.ok(difference > margin, `${agent.name} ${key}: ${difference} ± ${margin}`);
  };
  more(saver, "freeMeeples");
  more(builder, "payoff");
  more(blocker, "opponentPoints", -1);
  more(balanced, "wins");
});
