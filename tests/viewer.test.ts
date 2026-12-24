import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { test } from "node:test";
import { AGENTS } from "../src/agents/index.ts";
import { cellOf } from "../src/engine/board.ts";
import { Landscape } from "../src/engine/landscape.ts";
import { type Rotation, type Side, TILES, rotateEdges, segments } from "../src/engine/tiles.ts";
import { playGame } from "../src/experiments/play.ts";
import { stateHash } from "../src/formats/canonical.ts";
import { type GameRecord, recordProblems } from "../src/formats/record.ts";
import { featureStates, turnState } from "../src/formats/state.ts";
import { DIORAMA } from "../src/viewer/diorama.ts";
import { FIRST_GAME, REPLAYS } from "../src/viewer/games.ts";
import { type Piece, cityShape, inRings, layout, meepleSpot, roadLine, segmentAt, standing, toBoard, toLine } from "../src/viewer/layout.ts";
import { featureOf, gameAt, lastStep, meeplesOf, placedTiles } from "../src/viewer/replay.ts";
import { SIZE, fieldsFromDrawing, rasterize } from "../scripts/tile-geometry.ts";

const SEEDS = [1, 2, 3, 4, 5];
const one = (tile: string, rotation: Rotation = 0, seed = 1) => layout([{ tile, x: 0, y: 0, rotation }], seed);
/** The kind of ground at a spot on an unturned tile, from the separate drawing code that the engine was checked against. */
const groundOf = (cells: ReturnType<typeof rasterize>, x: number, z: number) => cells[Math.min(SIZE - 1, Math.floor((z + 5) * 10)) * SIZE + Math.min(SIZE - 1, Math.floor((x + 5) * 10))]!;
const near = (p: { x: number; z: number }, x: number, z: number) => Math.hypot(p.x - x, p.z - z);

test("city ground covers exactly the cities of the drawing, on all 24 tiles", () => {
  for (const tile of TILES) {
    rasterize(tile).forEach((cell, i) => {
      const [x, z] = [((i % SIZE) + 0.5) / 10 - 5, (Math.floor(i / SIZE) + 0.5) / 10 - 5];
      const shapes = tile.cities.map((c) => cityShape(c.sides));
      if (shapes.some((s) => inRings(s.rings, [x, z])) === (cell.kind === "city")) return;
      // Only cells cut by the border itself may differ: one cell is 0.1 wide.
      assert.ok(shapes.some((s) => s.walls.some((w) => toLine([x, z], w) < 0.08)), `${tile.id} differs at ${x},${z}`);
    });
  }
});

test("scenery stands only where it belongs", () => {
  for (const tile of TILES) {
    const cells = rasterize(tile);
    for (const seed of SEEDS) for (const p of one(tile.id, 0, seed).filter((q) => q.scenery)) {
      const home = p.model === "house" || p.model === "cottage";
      assert.equal(groundOf(cells, p.x, p.z).kind, home ? "city" : "field", `${p.model} on ${tile.id}`);
      // Nothing reaches across a border: the ground is the same kind all around the model.
      const r = home ? 0.8 : p.model === "tuft" ? 0 : 0.35;
      for (let a = 0; a < 6.28; a += 0.4) {
        const g = groundOf(cells, p.x + r * Math.cos(a), p.z + r * Math.sin(a));
        assert.deepEqual([g.kind, g.index], Object.values(groundOf(cells, p.x, p.z)), `${p.model} crosses a border on ${tile.id}`);
      }
    }
  }
});

test("walls have no holes, and only a road opens a gate", () => {
  for (const tile of TILES) {
    const pieces = one(tile.id);
    const wall = pieces.filter((p) => /^(wall|tower|gate)/.test(p.model));
    for (const city of tile.cities) for (const line of cityShape(city.sides).walls)
      for (const [x, z] of line) assert.ok(wall.some((p) => near(p, x, z) < (p.model === "gate" ? 1.3 : 0.6)), `hole in a wall of ${tile.id} at ${x},${z}`);
    const gates = tile.cities.some((c) => c.sides.length === 3) && tile.roads.length > 0 ? 1 : 0;
    assert.equal(pieces.filter((p) => p.model === "gate").length, gates, tile.id);
  }
});

/** Both ends of a road model on the board. */
function ends(p: Piece): [number, number][] {
  const at = (x: number, z: number): [number, number] => [p.x + x * Math.cos(p.turn) + z * Math.sin(p.turn), p.z - x * Math.sin(p.turn) + z * Math.cos(p.turn)];
  return p.model === "road" ? [[p.x, p.z], at(5 * p.stretch, 0)] : [at(5, 0), at(0, -5)];
}

test("a road reaches the middle of every road side and no other, in every rotation", () => {
  const spot: Record<Side, [number, number]> = { N: [0, -5], E: [5, 0], S: [0, 5], W: [-5, 0] };
  for (const tile of TILES) for (const rotation of [0, 1, 2, 3] as const) {
    const reached = one(tile.id, rotation).filter((p) => p.model.startsWith("road")).flatMap(ends);
    (Object.keys(spot) as Side[]).forEach((_, i) => {
      const [x, z] = Object.values(spot)[(i + rotation) % 4]!;
      assert.equal(reached.some((e) => Math.hypot(e[0] - x, e[1] - z) < 0.01), tile.edges[i] === "r", `${tile.id} turned ${rotation}, side ${i}`);
    });
  }
  assert.equal(roadLine(["N", "S"]).length, 2);
});

test("a keep never stands on a wall", () => {
  for (const tile of TILES) for (const p of one(tile.id).filter((q) => q.model === "keep"))
    for (const city of tile.cities) for (const w of cityShape(city.sides).walls) assert.ok(toLine([p.x, p.z], w) > 1.2, tile.id);
});

test("keeps, crossings and monasteries match the tile", () => {
  for (const tile of TILES) {
    const count = (model: string) => one(tile.id).filter((p) => p.model === model).length;
    assert.equal(count("keep"), tile.cities.reduce((n, c) => n + c.pennants, 0), tile.id);
    assert.equal(count("monastery"), tile.monastery ? 1 : 0, tile.id);
    assert.equal(count("crossing"), tile.roads.length > 1 ? 1 : 0, tile.id);
  }
});

test("the diorama is a legal board, always looks the same, and meeples only clear scenery away", () => {
  const land = new Landscape();
  for (const t of DIORAMA.tiles) land.place(TILES.findIndex((q) => q.id === t.tile), cellOf(t.x, t.y), t.rotation);
  const bare = layout(DIORAMA.tiles, 7), dressed = standing(bare, 9, DIORAMA.meeples);
  assert.deepEqual(layout(DIORAMA.tiles, 7), bare);
  assert.deepEqual(standing(bare, 9, []), bare);
  const kept = new Set(dressed.map((p) => JSON.stringify(p)));
  for (const p of bare) if (!p.scenery) assert.ok(kept.has(JSON.stringify(p)));
  assert.ok(dressed.length < bare.length);
  for (const p of dressed) if (p.scenery && p.model !== "tuft") for (const m of DIORAMA.meeples) assert.ok(near(p, m.x, m.z) >= 1.65);
});

test("every turned tile is the unturned tile, turned clockwise", () => {
  for (const tile of TILES) {
    const plain = one(tile.id);
    for (const rotation of [1, 2, 3] as const) one(tile.id, rotation).forEach((p, i) => {
      const q = plain[i]!, a = (-rotation * Math.PI) / 2; // Clockwise from above, so a negative turn in Three.js.
      assert.ok(near(p, q.x * Math.cos(a) + q.z * Math.sin(a), q.z * Math.cos(a) - q.x * Math.sin(a)) < 1e-9 && p.model === q.model && p.scenery === q.scenery, `${tile.id} turned ${rotation}`);
      assert.ok(Math.abs(Math.sin((p.turn - q.turn - a) / 2)) < 1e-9, `${p.model} on ${tile.id} turned ${rotation}`);
    });
  }
});

test("city ground reaches the middle of every city side and no other, in every rotation", () => {
  const middles: [number, number][] = [[0, -4.9], [4.9, 0], [0, 4.9], [-4.9, 0]];
  for (const tile of TILES) for (const rotation of [0, 1, 2, 3] as const) rotateEdges(tile.edges, rotation).split("").forEach((edge, side) => {
    // The rings turned onto the board, as the ground painter draws them.
    const inside = tile.cities.some((c) => inRings(cityShape(c.sides).rings.map((r) => r.map((p) => toBoard({ tile: tile.id, x: 0, y: 0, rotation }, p))), middles[side]!));
    assert.equal(inside, edge === "c", `${tile.id} turned ${rotation}, side ${side}`);
  });
});

test("a meeple stands on exactly the feature it claims, on every tile in every rotation", () => {
  for (const tile of TILES) {
    const cells = rasterize(tile);
    const ports = fieldsFromDrawing(tile, cells).map((f) => String(f.ports));
    for (const segment of segments(tile)) for (const rotation of [0, 1, 2, 3] as const) {
      const spot = meepleSpot({ tile: tile.id, x: 0, y: 0, rotation }, segment, 0);
      const a = (rotation * Math.PI) / 2, ground = groundOf(cells, spot.x * Math.cos(a) + spot.z * Math.sin(a), spot.z * Math.cos(a) - spot.x * Math.sin(a));
      const name = `${segment} on ${tile.id} turned ${rotation}: ${spot.x},${spot.z}`;
      assert.equal(spot.lying === true, segment[0] === "f", name);
      if (segment === "m") { assert.ok(Math.hypot(spot.x, spot.z) < 3.2, name); continue; }
      assert.equal(ground.kind, { c: "city", r: "road", f: "field" }[segment[0]!], name);
      if (segment[0] === "f") assert.equal(ports[ground.index], String(tile.fields[Number(segment[1])]!.ports), name);
      else assert.equal(ground.index, Number(segment[1]), name);
    }
  }
});

const GAMES = globSync("data/replays/*.json").map((f) => JSON.parse(readFileSync(f, "utf8")) as GameRecord);

test("the list of replays matches the files", () => {
  assert.deepEqual([...REPLAYS.map((r) => r.name), "balanced-blocker"].sort(), globSync("data/replays/*.json").map((f) => basename(f, ".json")).sort());
  for (const r of REPLAYS) assert.equal((JSON.parse(readFileSync(`data/replays/${r.name}.json`, "utf8")) as GameRecord).agents.length, r.players);
  assert.ok(REPLAYS.some((r) => r.name === FIRST_GAME));
  assert.deepEqual([...new Set(REPLAYS.map((r) => r.players))].sort(), [2, 3, 4, 5]);
});

test("published replays are real games: the engine reaches every recorded state", () => {
  assert.ok(GAMES.length > 0);
  for (const record of GAMES) {
    assert.deepEqual(recordProblems(record), []);
    // Players that think ahead take minutes for this. fixtures/agents/ locks how they play, and scripts/replays.ts made their games.
    if (!record.agents.some((a) => a.config && "futures" in a.config)) assert.deepEqual(playGame(record.agents.map((a) => AGENTS.find((b) => b.name === a.name && b.version === a.version)!), record.seeds), record);
    const tiles = placedTiles(record);
    record.turns.forEach((turn, i) => {
      const game = gameAt(record, i + 1), meeples = meeplesOf(game, tiles);
      const used = record.turns.slice(0, i + 1).reduce((n, t) => n + t.discarded.length + 1, 0);
      assert.equal(stateHash(turnState(game, record.deck.length - used)), turn.stateHash, `turn ${i + 1}`);
      assert.equal(meeples.length, game.supply.reduce((n, left) => n + 7 - left, 0));
      game.supply.forEach((left, player) => assert.equal(meeples.filter((m) => m.player === player).length, 7 - left));
    });
    const end = gameAt(record, lastStep(record));
    assert.equal(stateHash(turnState(end, 0)), record.finalHash);
    assert.deepEqual(end.scores, record.finalScores);
    assert.deepEqual(meeplesOf(end, tiles), []);
  }
});

test("a growing board never changes what already stands", () => {
  const tiles = placedTiles(GAMES[0]!), all = layout(tiles, 7);
  for (const count of [1, 2, 21, 51]) assert.deepEqual(standing(all, count, []), layout(tiles.slice(0, count), 7));
});

test("clicking a spot finds the feature drawn there, on every tile in every rotation", () => {
  for (const tile of TILES) {
    const cells = rasterize(tile), ports = fieldsFromDrawing(tile, cells).map((f) => String(f.ports));
    for (let x = -4.25; x < 5; x += 0.5) for (let z = -4.25; z < 5; z += 0.5) {
      const around = [-0.7, 0, 0.7].flatMap((dx) => [-0.7, 0, 0.7].map((dz) => groundOf(cells, x + dx, z + dz)));
      const { kind, index } = around[4]!;
      if (tile.monastery && kind === "field" && Math.hypot(x, z) < 2.4) continue; // The 3D monastery has a yard, which the drawing lacks.
      if (around.some((g) => g.kind !== kind || g.index !== index)) continue; // Too close to a border to be clear.
      const expected = kind === "building" ? (tile.monastery ? /^m$/ : /^r/) : new RegExp(`^${kind[0]}${kind === "field" ? tile.fields.findIndex((f) => String(f.ports) === ports[index]) : index}$`);
      for (const rotation of [0, 1, 2, 3] as const) {
        const placed = { tile: tile.id, x: 3, y: -2, rotation };
        assert.match(segmentAt(placed, toBoard(placed, [x, z])), expected, `${tile.id} turned ${rotation} at ${x},${z}`);
      }
    }
    for (const segment of segments(tile)) if (segment !== "m") {
      const placed = { tile: tile.id, x: 1, y: 1, rotation: 1 as const }, spot = meepleSpot(placed, segment, 0);
      assert.equal(segmentAt(placed, [spot.x, spot.z]), segment, tile.id);
    }
  }
});

test("a selected feature is the one the independent state lists", () => {
  const record = GAMES[0]!;
  for (const step of [5, 30, 71]) {
    const game = gameAt(record, step), states = featureStates(game.land, 2);
    let parts = 0;
    for (const state of states) {
      const tile = placedTiles(record).findIndex((t) => t.x === state.x && t.y === state.y), found = featureOf(game, tile, state.segment);
      for (const key of ["kind", "tiles", "pennants", "complete", "completedCities", "meeples"] as const) assert.deepEqual(found[key], state[key]);
      assert.equal(new Set(found.parts.map((p) => p.tile)).size, state.kind === "monastery" ? 1 : state.tiles);
      parts += found.parts.length;
    }
    assert.equal(parts, placedTiles(record).slice(0, step + 1).reduce((n, t) => n + segments(TILES.find((q) => q.id === t.tile)!).length, 0));
  }
});
