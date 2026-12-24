import assert from "node:assert/strict";
import { test } from "node:test";
import { SIZE, fieldsFromDrawing, rasterize } from "../scripts/tile-geometry.ts";
import { cellOf, placementCell, placementRotation, xOf, yOf } from "../src/engine/board.ts";
import { Landscape } from "../src/engine/landscape.ts";
import { seededRandom, shuffled, type Random } from "../src/engine/random.ts";
import { START_TILE, TILES, segments } from "../src/engine/tiles.ts";
import { featureStates, type FeatureState } from "../src/formats/state.ts";

const type = (id: string) => TILES.findIndex((t) => t.id === id);
const START = type(START_TILE);
const DECK = TILES.flatMap((t, i) => Array<number>(t.count - (i === START ? 1 : 0)).fill(i));
const DELTA = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;

interface Placed { type: number; x: number; y: number; rotation: number }

/** Slow reference: walks the whole board from the catalog's text, with no running totals. */
function recount(placed: Placed[]): FeatureState[] {
  const at = new Map(placed.map((p) => [`${p.x},${p.y}`, p]));
  // What a tile shows at a side ("c0", "r1") or half-side ("f0"), after turning it.
  const center = (p: Placed, side: number) => {
    const name = "NESW"[(side + 4 - p.rotation) % 4]!;
    const find = (list: { sides: string[] }[], letter: string) => {
      const i = list.findIndex((c) => c.sides.includes(name));
      return i < 0 ? undefined : letter + i;
    };
    return find(TILES[p.type]!.cities, "c") ?? find(TILES[p.type]!.roads, "r");
  };
  const half = (p: Placed, port: number) => {
    const i = TILES[p.type]!.fields.findIndex((f) => f.ports.includes((port + 8 - 2 * p.rotation) % 8));
    return i < 0 ? undefined : `f${i}`;
  };
  const key = (p: Placed, segment: string) => `${p.x},${p.y},${segment}`;
  const links = new Map<string, string[]>(placed.flatMap((p) => segments(TILES[p.type]!).map((s) => [key(p, s), []])));
  const open = new Set<string>();
  for (const p of placed)
    DELTA.forEach(([dx, dy], side) => {
      const q = at.get(`${p.x + dx},${p.y + dy}`);
      const mine = center(p, side);
      if (mine && !q) open.add(key(p, mine));
      if (mine && q) links.get(key(p, mine))!.push(key(q, center(q, (side + 2) % 4)!));
      // Going clockwise, the first half of my side touches the last half of theirs.
      for (const h of [0, 1]) {
        const field = half(p, 2 * side + h);
        if (field && q) links.get(key(p, field))!.push(key(q, half(q, 2 * ((side + 2) % 4) + 1 - h)!));
      }
    });

  const groupOf = new Map<string, string[]>();
  for (const start of links.keys()) {
    if (groupOf.has(start)) continue;
    const group = [start];
    groupOf.set(start, group);
    for (const s of group) for (const t of links.get(s)!) if (!groupOf.has(t)) { groupOf.set(t, group); group.push(t); }
  }
  const split = (s: string) => { const [x, y, segment] = s.split(","); return { x: +x!, y: +y!, segment: segment! }; };
  const order = (a: { x: number; y: number; segment: string }, b: typeof a) => a.x - b.x || a.y - b.y || a.segment.localeCompare(b.segment);
  const closed = (group: string[]) => !group.some((s) => open.has(s));
  return [...new Set(groupOf.values())]
    .map((group) => {
      const parts = group.map(split).sort(order);
      const first = parts[0]!;
      const tile = (s: { x: number; y: number }) => TILES[at.get(`${s.x},${s.y}`)!.type]!;
      const letter = first.segment[0]!;
      const around = placed.filter((p) => Math.abs(p.x - first.x) <= 1 && Math.abs(p.y - first.y) <= 1).length;
      const cities = new Set(letter === "f" ? parts.flatMap((s) => tile(s).fields[+s.segment[1]!]!.cities.map((c) => groupOf.get(`${s.x},${s.y},c${c}`)!)) : []);
      return {
        kind: ({ c: "city", r: "road", f: "field", m: "monastery" } as const)[letter as "c"],
        ...first,
        tiles: letter === "m" ? around : new Set(parts.map((s) => `${s.x},${s.y}`)).size,
        pennants: letter === "c" ? parts.reduce((n, s) => n + tile(s).cities[+s.segment[1]!]!.pennants, 0) : 0,
        complete: letter === "m" ? around === 9 : letter !== "f" && closed(group),
        completedCities: [...cities].filter(closed).length,
        meeples: [],
      };
    })
    .sort(order);
}

/** Plays random legal placements, calling `after` each time. */
function playRandom(random: Random, after: (land: Landscape, placed: Placed[], tile: number) => void): Landscape {
  const land = new Landscape();
  const placed: Placed[] = [];
  for (const tile of [START, ...shuffled(DECK, random)]) {
    const moves: number[] = [];
    const count = placed.length ? land.board.placements(tile, moves) : moves.push(cellOf(0, 0) * 4);
    if (!count) continue;
    const move = moves[Math.floor(random() * count)]!;
    const [cell, rotation] = [placementCell(move), placementRotation(move)];
    land.place(tile, cell, rotation);
    placed.push({ type: tile, x: xOf(cell), y: yOf(cell), rotation });
    after(land, placed, tile);
  }
  return land;
}

test("F1-F5, G7, E5: tracked features equal a full recount after every placement", () => {
  const met = { roads: 0, cities: 0, monasteries: 0, countedOnce: 0, bordered: 0 };
  for (let seed = 0; seed < 40; seed++)
    playRandom(seededRandom(seed, "features"), (land, placed) => {
      const states = featureStates(land);
      assert.deepEqual(states, recount(placed), `seed ${seed}, tile ${placed.length}`);
      for (const f of states) {
        if (f.complete) met[f.kind === "road" ? "roads" : f.kind === "city" ? "cities" : "monasteries"]++;
        met.bordered += f.completedCities;
      }
      // Open ends are not in the recorded state, but a wrong count would spoil later scoring.
      for (const s of land.cells.flatMap((_, t) => land.segmentsOf(t))) {
        if (land.feature(s) !== s || !["road", "city"].includes(land.kind(s))) continue;
        const open = land.members(s).reduce((sum, m) => {
          const p = placed[m >> 3]!;
          const name = land.segmentName(m);
          const { sides } = TILES[p.type]![name[0] === "c" ? "cities" : "roads"][+name[1]!]!;
          return sum + sides.filter((side) => { const [dx, dy] = DELTA[("NESW".indexOf(side) + p.rotation) % 4]!; return !placed.some((q) => q.x === p.x + dx && q.y === p.y + dy); }).length;
        }, 0);
        assert.equal(land.openEnds(s), open, `seed ${seed}, tile ${placed.length}, segment ${s}`);
      }
      for (const s of land.cells.flatMap((_, t) => land.segmentsOf(t)))
        if (land.kind(s) !== "field" && land.kind(s) !== "monastery" && land.members(s).length > land.tileCount(s)) met.countedOnce++;
    });
  // The random games must actually have reached the hard cases.
  for (const [what, times] of Object.entries(met)) assert.ok(times > 0, what);
});

/** The features plus the tracker's internal values for every tile on the board. */
function everything(land: Landscape): string {
  const inside = land as unknown as Record<string, ArrayLike<number>>;
  const internal = ["parent", "weight", "openSides", "pennantCount", "claims", "ring", "log", "logStart"].map((name) => {
    const values = Array.from(inside[name]!);
    return name.startsWith("log") ? values : land.cells.flatMap((_, turn) => land.segmentsOf(turn).map((s) => values[s]));
  });
  return JSON.stringify([featureStates(land), internal]);
}

test("undo restores every earlier set of features, including after trial moves", () => {
  for (let seed = 0; seed < 15; seed++) {
    const random = seededRandom(seed, "undo-features");
    const history: string[] = [];
    const land = playRandom(random, (l) => {
      const now = everything(l);
      // Look two placements ahead and come back, as a search does.
      let depth = 0;
      for (const tile of [Math.floor(random() * TILES.length), Math.floor(random() * TILES.length)]) {
        const moves: number[] = [];
        const count = l.board.placements(tile, moves);
        if (!count || l.cells.length > 71) continue;
        const move = moves[Math.floor(random() * count)]!;
        l.place(tile, placementCell(move), placementRotation(move));
        depth++;
      }
      while (depth--) l.undo();
      assert.equal(everything(l), now);
      history.push(now);
    });
    while (history.length) {
      assert.equal(everything(land), history.pop());
      land.undo();
    }
    assert.equal(land.cells.length, 0);
  }
});

test("F4, F5: features equal the regions seen when the tile drawings are put side by side", () => {
  const drawings = TILES.map((tile) => {
    const cells = rasterize(tile);
    const names = fieldsFromDrawing(tile, cells).map((f) => `f${tile.fields.findIndex((g) => g.ports.join() === f.ports.join())}`);
    return cells.map((c) => (c.kind === "field" ? names[c.index]! : c.kind === "building" ? "" : c.kind[0]! + c.index));
  });
  // Pixel i of a side, counted clockwise.
  const pixel = (p: Placed, side: number, i: number) => {
    const s = (side + 4 - p.rotation) % 4;
    const [x, y] = [[i, 0], [SIZE - 1, i], [SIZE - 1 - i, SIZE - 1], [0, SIZE - 1 - i]][s]!;
    return drawings[p.type]![y! * SIZE + x!]!;
  };
  for (let seed = 0; seed < 25; seed++) {
    let placed: Placed[] = [];
    const land = playRandom(seededRandom(seed, "drawing"), (_, p) => (placed = p));
    const group = new Map<string, Set<string>>();
    for (const p of placed) for (const s of segments(TILES[p.type]!)) group.set(`${p.x},${p.y},${s}`, new Set([`${p.x},${p.y},${s}`]));
    for (const p of placed)
      DELTA.forEach(([dx, dy], side) => {
        const q = placed.find((o) => o.x === p.x + dx && o.y === p.y + dy);
        // Pixels next to a corner are skipped: touching at a point is not a connection.
        for (let i = 5; q && i < SIZE - 5; i++) {
          const [mine, theirs] = [pixel(p, side, i), pixel(q, (side + 2) % 4, SIZE - 1 - i)];
          assert.equal(mine[0], theirs[0], "the drawings do not line up");
          const [a, b] = [group.get(`${p.x},${p.y},${mine}`)!, group.get(`${q.x},${q.y},${theirs}`)!];
          if (a !== b) for (const s of b) { a.add(s); group.set(s, a); }
        }
      });
    const seen = [...new Set(group.values())].map((g) => [...g].sort().join(" ")).sort();
    const all = land.cells.flatMap((_, turn) => land.segmentsOf(turn));
    const name = (s: number) => `${xOf(land.cell(s))},${yOf(land.cell(s))},${land.segmentName(s)}`;
    const tracked = all.filter((s) => land.feature(s) === s).map((s) => land.members(s).map(name).sort().join(" ")).sort();
    assert.deepEqual(tracked, seen, `seed ${seed}`);
  }
});

function build(...tiles: [id: string, x: number, y: number, rotation: number][]): FeatureState[] {
  const land = new Landscape();
  for (const [id, x, y, rotation] of tiles) land.place(type(id), cellOf(x, y), rotation);
  return featureStates(land);
}
const of = (states: FeatureState[], kind: string) => states.filter((f) => f.kind === kind).map((f) => [f.tiles, f.complete]);

test("X1: a road between two junctions", () => {
  const states = build(["road-junction", 0, 0, 0], ["road-straight", 1, 0, 1], ["road-straight", 2, 0, 1], ["road-junction", 3, 0, 0]);
  assert.deepEqual(of(states, "road").filter(([tiles]) => tiles !== 1), [[4, true]]);
});

test("X2: a loop of four curves is complete and separates its inside field", () => {
  const states = build(["road-curve", 0, 0, 2], ["road-curve", 1, 0, 1], ["road-curve", 1, 1, 0], ["road-curve", 0, 1, 3]);
  assert.deepEqual(of(states, "road"), [[4, true]]);
  assert.equal(of(states, "field").length, 2);
});

test("X3: a road that returns to its own junction counts that tile once", () => {
  const states = build(["road-junction", 0, 0, 2], ["road-curve", 1, 0, 1], ["road-curve", 1, 1, 0], ["road-curve", 0, 1, 3]);
  assert.deepEqual(of(states, "road").sort(), [[1, false], [4, true]]);
});

test("X4: two caps make a complete city that borders both fields", () => {
  const states = build(["city-cap", 0, 0, 0], ["city-cap", 0, 1, 2]);
  assert.deepEqual(of(states, "city"), [[2, true]]);
  assert.deepEqual(states.filter((f) => f.kind === "field").map((f) => f.completedCities), [1, 1]);
});

test("X7: a tile whose two cities join elsewhere counts once", () => {
  const states = build(["city-caps-adjacent", 0, 0, 0], ["city-corner", 0, 1, 2], ["city-corner", 1, 1, 3], ["city-corner", 1, 0, 0]);
  assert.deepEqual(of(states, "city"), [[4, true]]);
});

test("G7: counts stay correct after billions of earlier counts", () => {
  const land = new Landscape();
  (land as unknown as { pass: number }).pass = 2 ** 31 + 5;
  for (const [id, x, y, r] of [["road-junction", 0, 0, 2], ["road-curve", 1, 0, 1], ["road-curve", 1, 1, 0], ["road-curve", 0, 1, 3]] as const) land.place(type(id), cellOf(x, y), r);
  assert.equal(Math.max(...land.segmentsOf(0).filter((s) => land.kind(s) === "road").map((s) => land.tileCount(s))), 4);
});
