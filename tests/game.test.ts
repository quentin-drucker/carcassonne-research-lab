import assert from "node:assert/strict";
import { test } from "node:test";
import { randomGame } from "../scripts/random-games.ts";
import { cellOf, placementCell, placementRotation } from "../src/engine/board.ts";
import { Game, NO_MEEPLE, winShares } from "../src/engine/game.ts";
import { seededRandom } from "../src/engine/random.ts";
import { START_TILE, TILES } from "../src/engine/tiles.ts";
import { turnState } from "../src/formats/state.ts";

const type = (id: string) => TILES.findIndex((t) => t.id === id);

/** Segment on the last tile, by name. */
function last(game: Game, name: string): number {
  const segment = game.land.segmentsOf(game.land.cells.length - 1).find((s) => game.land.segmentName(s) === name);
  assert.ok(segment !== undefined, name);
  return segment;
}

type Move = [id: string, x: number, y: number, rotation: number, meeple?: string];
/** Seats alternate, A first. The board always starts with the starting tile: city north, road east to west. */
function play(game: Game, ...moves: Move[]): Game {
  for (const [id, x, y, rotation, meeple] of moves) {
    game.place(type(id), cellOf(x, y), rotation);
    game.finishTurn(meeple ? last(game, meeple) : NO_MEEPLE);
  }
  return game;
}
const result = (game: Game) => [game.scores, game.supply];

test("X1, G2: a road of four tiles", () => {
  const game = play(new Game(2), ["road-straight", 1, 0, 1, "r0"], ["road-junction", 2, 0, 0], ["road-junction", -1, 0, 0]);
  assert.deepEqual(result(game), [[4, 0], [7, 7]]);
});

test("X2: a loop of four curves", () => {
  const game = play(new Game(2), ["road-curve", 0, -1, 3, "r0"], ["road-curve", 1, -1, 0], ["road-curve", 1, -2, 1], ["road-curve", 0, -2, 2]);
  assert.deepEqual(result(game), [[4, 0], [7, 7]]);
});

test("X3, G7: a road back to its own junction", () => {
  const game = play(new Game(2), ["road-curve", 0, -1, 3, "r0"], ["road-curve", 1, -1, 0], ["road-curve", 1, -2, 1], ["road-junction", 0, -2, 2]);
  assert.deepEqual(result(game), [[4, 0], [7, 7]]);
});

test("X4, X12, M5: claiming a two-tile city while completing it", () => {
  const game = new Game(2);
  game.place(type("city-cap"), cellOf(0, 1), 2);
  game.finishTurn(last(game, "c0"));
  assert.deepEqual(result(game), [[4, 0], [7, 7]]);
  assert.equal(game.canClaim(last(game, "f0")), false);
});

test("X5, G3: a three-tile city with a pennant", () => {
  const game = play(new Game(2), ["city-band-pennant", 0, 1, 1, "c0"], ["city-cap", 0, 2, 2]);
  assert.deepEqual(result(game), [[8, 0], [7, 7]]);
});

test("X7, G7: a tile with two segments in one city counts once", () => {
  const game = play(new Game(2), ["road-straight", 1, 0, 1], ["city-caps-adjacent", 1, 1, 0, "c0"], ["city-corner", 1, 2, 2], ["city-corner", 2, 2, 3], ["city-corner", 2, 1, 0]);
  assert.deepEqual(result(game), [[0, 8], [7, 7]]);
});

const twoClaimedCaps: Move[] = [["road-straight", 1, 0, 1], ["road-straight", -1, 0, 1], ["city-cap", 1, 1, 3, "c0"], ["city-cap", -1, 1, 1, "c0"]];

test("X8, G5: tied players both get all points", () => {
  const game = play(new Game(2), ...twoClaimedCaps, ["city-three-pennant", 0, 1, 2]);
  assert.deepEqual(result(game), [[10, 10], [7, 7]]);
});

test("X9, G6, G8: the majority gets the points once and every meeple returns", () => {
  const game = play(new Game(2), ...twoClaimedCaps);
  stand(game, game.land.segmentsOf(0)[0]!, 0); // on the starting tile's city, which play cannot reach
  play(game, ["city-three-pennant", 0, 1, 2]);
  assert.deepEqual(result(game), [[10, 0], [7, 7]]);
});

test("X10, M3, M4: joined roads share the feature and cannot be claimed again", () => {
  const game = play(new Game(2), ["road-straight", 1, 0, 1, "r0"], ["road-curve", 1, 1, 2, "r0"], ["road-curve", 2, 0, 1]);
  game.place(type("road-curve"), cellOf(2, 1), 0);
  const road = last(game, "r0");
  assert.deepEqual([game.land.meeples(road, 0), game.land.meeples(road, 1)], [1, 1]);
  assert.equal(game.canClaim(road), false);
  assert.throws(() => game.finishTurn(road));
  game.finishTurn();
  assert.deepEqual(result(game), [[0, 0], [6, 6]]);
});

test("X11, M1: no meeples left, and an unclaimed city scores nothing", () => {
  const game = new Game(2);
  game.supply[0] = 0;
  game.place(type("city-cap"), cellOf(0, 1), 2);
  assert.equal(game.canClaim(last(game, "c0")), false);
  game.finishTurn();
  assert.deepEqual(result(game), [[0, 0], [0, 7]]);
});

test("M1, M2: only an existing segment of the tile just placed can be claimed", () => {
  const game = new Game(2);
  const start = game.land.segmentsOf(0);
  game.place(type("road-straight"), cellOf(1, 0), 1);
  assert.ok(game.canClaim(last(game, "r0")));
  for (const segment of [...start, last(game, "f1") + 1, -1]) assert.equal(game.canClaim(segment), false);
});

test("X13, M6: a meeple returned this turn cannot be placed this turn", () => {
  const game = new Game(2);
  game.supply[0] = 1;
  play(game, ["city-band", 0, 1, 1, "c0"], ["road-straight", 1, 0, 1]);
  game.place(type("city-cap"), cellOf(0, 2), 2);
  assert.equal(game.canClaim(last(game, "f0")), false);
  game.finishTurn();
  assert.deepEqual(result(game), [[6, 0], [1, 7]]);
});

test("X14, G4: the opponent places the last tile around a monastery", () => {
  const game = play(new Game(2), ["monastery", 0, -1, 0, "m"], ["road-straight", 1, 0, 1], ["road-straight", -1, 0, 1], ["monastery", 1, -1, 0], ["monastery", -1, -1, 0], ["monastery", 1, -2, 0], ["monastery", -1, -2, 0]);
  assert.deepEqual(result(game), [[0, 0], [6, 7]]);
  play(game, ["monastery", 0, -2, 0]);
  assert.deepEqual(result(game), [[9, 0], [7, 7]]);
});

test("X15, G1: one tile completes a road, a city and a neighboring monastery", () => {
  const game = play(new Game(2),
    ["monastery", 0, -1, 0, "m"], ["road-junction", -1, 0, 0, "r0"], ["city-cap", 0, 1, 2], ["city-cap", 1, 1, 2, "c0"], ["monastery-road", -1, -1, 2],
    ["monastery-road", 1, -1, 2], ["monastery", -1, -2, 0], ["monastery", 0, -2, 0], ["monastery", 1, -2, 0]);
  assert.deepEqual(result(game), [[0, 0], [6, 5]]);
  play(game, ["city-cap-road-junction", 1, 0, 0]);
  assert.deepEqual(result(game), [[9, 7], [7, 7]]);
});

const fieldAt = (id: string, rotation: number, port: number) => `f${TILES[type(id)]!.fields.findIndex((f) => f.ports.includes((port + 8 - 2 * rotation) % 8))}`;
// The field north of an east-west road, found at the upper half of the tile's east side.
const northOfRoad = fieldAt("road-straight", 1, 2);
const northOfStart = fieldAt(START_TILE, 0, 2);
function finish(game: Game) {
  game.finishGame();
  return result(game);
}
/** Puts a meeple anywhere, for positions that are hard to reach by play. */
function stand(game: Game, segment: number, player: number): void {
  (game as unknown as { stand(segment: number, player: number): void }).stand(segment, player);
  game.supply[player]!--;
}

test("E2: an unfinished road", () => {
  assert.deepEqual(finish(play(new Game(2), ["road-straight", 1, 0, 1, "r0"])), [[2, 0], [7, 7]]);
});

test("X6, E3: an unfinished city with a pennant", () => {
  assert.deepEqual(finish(play(new Game(2), ["city-band-pennant", 0, 1, 1, "c0"], ["city-band", 0, 2, 1])), [[4, 0], [7, 7]]);
});

test("X16, E4: a monastery with five surrounding tiles", () => {
  const game = play(new Game(2), ["monastery", 0, -1, 0, "m"], ["road-straight", 1, 0, 1], ["road-straight", -1, 0, 1], ["monastery", 1, -1, 0], ["monastery", -1, -1, 0]);
  assert.deepEqual(finish(game), [[6, 0], [7, 7]]);
});

test("X17, E5: a field with two completed cities and one unfinished", () => {
  const game = play(new Game(2), [START_TILE, 1, 0, 0, northOfStart], ["city-cap", 0, 1, 2], ["city-cap", 1, 1, 2], [START_TILE, -1, 0, 0]);
  assert.deepEqual(finish(game), [[6, 0], [7, 7]]);
});

test("X18, E5: a city that borders one field on three tiles counts once", () => {
  const game = play(new Game(2), ["road-straight", 1, 0, 1, northOfRoad], ["road-straight", -1, 0, 1], ["city-cap", 1, 1, 3], ["city-cap", -1, 1, 1], ["city-three", 0, 1, 2]);
  assert.deepEqual(finish(game), [[3, 0], [7, 7]]);
});

test("X19, E6: one city counts for two separate fields", () => {
  assert.deepEqual(finish(play(new Game(2), ["city-cap", 0, 1, 2, "f0"], ["road-straight", 1, 0, 1, northOfRoad])), [[3, 3], [7, 7]]);
});

test("X20, E7: a tie for a field", () => {
  const game = play(new Game(2), ["road-straight", 1, 0, 1, northOfRoad], ["city-cap", 0, 1, 2], ["road-straight", 2, 0, 1], ["road-straight", -1, 0, 1]);
  stand(game, game.land.segmentsOf(0).find((s) => game.land.segmentName(s) === northOfStart)!, 0);
  for (const turn of [3, 4]) stand(game, game.land.segmentsOf(turn).find((s) => game.land.segmentName(s) === northOfRoad)!, 1);
  assert.deepEqual(finish(game), [[3, 3], [7, 7]]);
  assert.throws(() => game.place(0, cellOf(0, -1), 0));
  assert.throws(() => game.finishGame());
});

test("X22, E8: three of four players tie", () => {
  assert.deepEqual(winShares([50, 20, 50, 50]), [1 / 3, 0, 1 / 3, 1 / 3]);
});

test("undo restores meeples, scores and supply exactly, for whole and half turns", () => {
  const everything = (game: Game) => JSON.stringify([turnState(game, 0), game.placed, [...game.owner.slice(0, game.land.segmentLimit)], [...game.land.claims.slice(0, game.land.segmentLimit)]]);
  for (let seed = 0; seed < 12; seed++) {
    const history: string[] = [];
    const random = seededRandom(seed, "undo-game");
    let game!: Game;
    randomGame(seed, (g) => {
      game = g;
      if (g.final) {
        g.undo();
        assert.equal(everything(g), history.at(-1));
        return;
      }
      const now = everything(g);
      g.finishGame();
      g.undo();
      assert.equal(everything(g), now);
      const tile = Math.floor(random() * TILES.length);
      const moves: number[] = [];
      const count = g.land.board.placements(tile, moves);
      if (count && g.land.cells.length < 72) {
        const move = moves[Math.floor(random() * count)]!;
        g.place(tile, placementCell(move), placementRotation(move));
        const half = everything(g);
        for (const s of [NO_MEEPLE, ...g.land.segmentsOf(g.land.cells.length - 1)]) {
          if (s !== NO_MEEPLE && !g.canClaim(s)) continue;
          g.finishTurn(s);
          g.undo();
          assert.equal(everything(g), half);
        }
        g.undo();
      }
      assert.equal(everything(g), now);
      history.push(now);
    });
    while (history.length) {
      assert.equal(everything(game), history.pop());
      game.undo();
      game.undo();
    }
    assert.deepEqual([game.turn, game.land.cells.length], [0, 1]);
    assert.throws(() => game.undo());
  }
});

test("a refused placement changes nothing, and the game goes on", () => {
  const game = new Game(2);
  const south = cellOf(0, -1);
  const monastery = TILES.findIndex((t) => t.id === "monastery");
  const before = JSON.stringify(turnState(game, 71));
  const moves: number[] = [];
  game.land.board.placements(monastery, moves);
  for (const [tile, cell, rotation] of [[253 / 256, south, 0], [TILES.length, south, 0], [-1, south, 0], [monastery, south, 0.1], [monastery, south, 4], [monastery, south, -1], [monastery, 1e9, 0], [monastery, south + 0.5, 0]] as const) {
    assert.throws(() => game.place(tile, cell, rotation), /illegal placement/, `${tile} ${cell} ${rotation}`);
    const after: number[] = [];
    game.land.board.placements(monastery, after);
    assert.deepEqual([JSON.stringify(turnState(game, 71)), game.placed, after], [before, false, moves]);
  }
  game.place(monastery, south, 0);
  game.finishTurn();
  game.undo();
  game.undo();
  assert.equal(JSON.stringify(turnState(game, 71)), before);
});
