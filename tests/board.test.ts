import assert from "node:assert/strict";
import { test } from "node:test";
import { Board, ROTATIONS, cellOf, placementCell, placementRotation, xOf, yOf } from "../src/engine/board.ts";
import { seededRandom, shuffled } from "../src/engine/random.ts";
import { START_TILE, TILES, rotateEdges, type Rotation, type TileType } from "../src/engine/tiles.ts";

const START = TILES.findIndex((t) => t.id === START_TILE);
const DECK = TILES.flatMap((t, i) => Array<number>(t.count - (i === START ? 1 : 0)).fill(i));
const type = (id: string) => TILES.findIndex((t) => t.id === id);

/** Slow reference: compares letters on every cell near the board, sharing no code with the fast version. */
class SlowBoard {
  tiles = new Map<string, string>();
  fits(edges: string, x: number, y: number): boolean {
    if (this.tiles.has(`${x},${y}`)) return false;
    const touching = [[0, 1], [1, 0], [0, -1], [-1, 0]].map(([dx, dy]) => this.tiles.get(`${x + dx!},${y + dy!}`));
    return touching.some(Boolean) && touching.every((other, side) => !other || other[(side + 2) % 4] === edges[side]);
  }
  /** Every legal "x,y,edges". Rotations that look the same collapse into one entry. */
  placements(edges: string): Set<string> {
    const found = new Set<string>();
    const at = [...this.tiles.keys()].map((k) => k.split(",").map(Number));
    const range = (i: number) => [Math.min(...at.map((p) => p[i]!)) - 1, Math.max(...at.map((p) => p[i]!)) + 1] as const;
    const [[x0, x1], [y0, y1]] = [range(0), range(1)];
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++)
        for (let r = 0; r < 4; r++) {
          const turned = [0, 1, 2, 3].map((side) => edges[(side + 4 - r) % 4]).join("");
          if (this.fits(turned, x, y)) found.add(`${x},${y},${turned}`);
        }
    return found;
  }
}

const describe = (tile: number, p: number) =>
  `${xOf(placementCell(p))},${yOf(placementCell(p))},${rotateEdges(TILES[tile]!.edges, placementRotation(p))}`;

test("T2-T5: fast placements equal a brute-force search through whole random games", () => {
  let positions = 0;
  for (let seed = 0; seed < 60; seed++) {
    const random = seededRandom(seed, "test");
    const board = new Board();
    const slow = new SlowBoard();
    board.place(START, cellOf(0, 0), 0);
    slow.tiles.set("0,0", TILES[START]!.edges);
    for (const tile of shuffled(DECK, random)) {
      // Check the drawn tile and one other, so tiles that rarely fit are covered too.
      for (const t of [tile, Math.floor(random() * TILES.length)]) {
        const moves: number[] = [];
        const count = board.placements(t, moves);
        const expected = slow.placements(TILES[t]!.edges);
        assert.equal(count, expected.size, `seed ${seed}: duplicates or missing moves`);
        assert.deepEqual(new Set(moves.map((m) => describe(t, m))), expected);
        assert.equal(board.hasPlacement(t), expected.size > 0);
        positions++;
      }
      const moves: number[] = [];
      const count = board.placements(tile, moves);
      if (count === 0) continue;
      const move = moves[Math.floor(random() * count)]!;
      board.place(tile, placementCell(move), placementRotation(move));
      slow.tiles.set(`${xOf(placementCell(move))},${yOf(placementCell(move))}`, rotateEdges(TILES[tile]!.edges, placementRotation(move)));
    }
  }
  assert.ok(positions > 8000);
});

test("undo restores every earlier position exactly, including move order", () => {
  for (let seed = 0; seed < 20; seed++) {
    const random = seededRandom(seed, "undo");
    const board = new Board();
    const snapshots: string[] = [];
    const snapshot = () => JSON.stringify(board, (_, v) => (ArrayBuffer.isView(v) ? Array.from(v as Uint8Array).join("") : v));
    const deck = [START, ...shuffled(DECK, random)];
    for (const tile of deck) {
      const moves: number[] = [];
      const count = board.placements(tile, moves);
      if (board.size && !count) continue;
      // Try a move and take it back, as a search would, before choosing for real.
      const pick = () => (board.size ? moves[Math.floor(random() * count)]! : cellOf(0, 0) * 4);
      const before = snapshot();
      const trial = pick();
      board.place(tile, placementCell(trial), placementRotation(trial));
      board.undo();
      assert.equal(snapshot(), before);
      snapshots.push(before);
      const move = pick();
      board.place(tile, placementCell(move), placementRotation(move));
    }
    while (snapshots.length) {
      board.undo();
      assert.equal(snapshot(), snapshots.pop());
    }
    assert.equal(board.size, 0);
  }
});

test("T2, T3: corner contact, occupied cells and mismatched sides are refused", () => {
  const board = new Board();
  board.place(START, cellOf(0, 0), 0); // city N, road E and W, field S
  const monastery = type("monastery");
  assert.equal(board.canPlace(monastery, cellOf(0, -1), 0), true);
  assert.equal(board.canPlace(monastery, cellOf(0, 1), 0), false, "field against city");
  assert.equal(board.canPlace(monastery, cellOf(1, 0), 0), false, "field against road");
  assert.equal(board.canPlace(monastery, cellOf(1, -1), 0), false, "corner only");
  assert.equal(board.canPlace(monastery, cellOf(0, 0), 0), false, "occupied");
  assert.throws(() => board.place(monastery, cellOf(1, -1), 0), /illegal placement/);
  assert.equal(board.size, 1);
  board.place(monastery, cellOf(0, -1), 0);
  assert.equal(board.canPlace(monastery, cellOf(0, -1), 0), false, "occupied, although every side would match");
});

test("T4: a cap fits a city from the north only when its city faces south", () => {
  const board = new Board();
  board.place(START, cellOf(0, 0), 0);
  assert.deepEqual([0, 1, 2, 3].map((r) => board.canPlace(type("city-cap"), cellOf(0, 1), r)), [false, false, true, false]);
});

test("rotations listed once really are the same tile, not just the same edges", () => {
  const turn = (tile: TileType, r: number) => {
    const sides = (list: { sides: string[] }[]) => list.map((c) => c.sides.map((s) => ("NESW".indexOf(s) + r) % 4).sort().join("")).sort();
    return JSON.stringify([sides(tile.cities), sides(tile.roads), tile.fields.map((f) => f.ports.map((p) => (p + 2 * r) % 8).sort().join("")).sort()]);
  };
  TILES.forEach((tile, i) => {
    const distinct = new Set(([0, 1, 2, 3] as Rotation[]).map((r) => turn(tile, r))).size;
    assert.equal(ROTATIONS[i], distinct, tile.id);
  });
});

test("the board reaches as far as a game can go", () => {
  const board = new Board();
  const straight = type("road-straight");
  for (let x = 0; x <= 71; x++) board.place(straight, cellOf(x, 0), 1);
  assert.equal(board.canPlace(straight, cellOf(72, 0), 1), true);
  assert.deepEqual([xOf(cellOf(-71, 71)), yOf(cellOf(-71, 71))], [-71, 71]);
});

test("cells off the board are refused, not wrapped around to the other side", () => {
  assert.throws(() => cellOf(145, -2), RangeError);
  assert.throws(() => cellOf(0.5, 0), RangeError);
  const board = new Board();
  const monastery = type("monastery");
  assert.equal(board.canPlace(monastery, cellOf(73, 0), 0), false, "outer ring");
  board.place(monastery, cellOf(72, 0), 0);
  const moves: number[] = [];
  const count = board.placements(monastery, moves);
  assert.deepEqual(moves.slice(0, count).map((m) => [xOf(m >> 2), yOf(m >> 2)]).sort(), [[71, 0], [72, -1], [72, 1]]);
  assert.equal(board.canPlace(monastery, cellOf(-72, 1), 0), false);
});

test("seeds that could repeat another game are refused", () => {
  for (const seed of [332426173743104, 2 ** 32, -1, 0.5, NaN]) assert.throws(() => seededRandom(seed, "tiles"), RangeError);
  assert.notEqual(seededRandom(2 ** 32 - 1, "tiles")(), seededRandom(0, "tiles")());
});

test("random streams are repeatable, separate and even", () => {
  const take = (seed: number, stream: string) => Array.from({ length: 5 }, seededRandom(seed, stream));
  assert.deepEqual(take(1, "tiles"), take(1, "tiles"));
  assert.notDeepEqual(take(1, "tiles"), take(2, "tiles"));
  assert.notDeepEqual(take(1, "tiles"), take(1, "agent-0"));
  // First card of a 10-card shuffle over consecutive seeds, the way experiments use it. 27.9 is the 0.1% point for 9 df.
  const counts = Array<number>(10).fill(0);
  for (let seed = 0; seed < 20000; seed++) counts[shuffled([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], seededRandom(seed, "tiles"))[0]!]!++;
  assert.ok(counts.reduce((sum, n) => sum + (n - 2000) ** 2 / 2000, 0) < 27.9, counts.join());
});
