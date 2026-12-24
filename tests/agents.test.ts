import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { Ajv } from "ajv";
import { type Agent, legalMoves, pick } from "../src/agents/agent.ts";
import { AGENTS, agentId } from "../src/agents/index.ts";
import { random } from "../src/agents/random.ts";
import { greedy } from "../src/agents/strategies.ts";
import { cellOf } from "../src/engine/board.ts";
import { NO_MEEPLE } from "../src/engine/game.ts";
import { seededRandom } from "../src/engine/random.ts";
import { TILES } from "../src/engine/tiles.ts";
import { canonicalJson } from "../src/formats/canonical.ts";
import { recordProblems } from "../src/formats/record.ts";
import { turnState } from "../src/formats/state.ts";
import { playGame } from "../src/experiments/play.ts";
import { checkerReport } from "../scripts/random-games.ts";

const seedsFor = (seed: number, players: number) => ({ tiles: seed, agents: Array.from({ length: players }, (_, seat) => 1000 * seed + seat) });
const table = (agent: Agent, players: number) => Array<Agent>(players).fill(agent);

/** The choices of an agent on every ninth turn of a game between others. Whole games of an agent that thinks ahead would take minutes, and canonical text has no room for its decimal settings. */
function someMoves(agent: Agent, players: number): string {
  const moves: unknown[] = [];
  let turn = 0;
  const asked: Agent = { ...greedy, choose: (p, rng) => { if (turn++ % 9 === players) moves.push(agent.choose(p, seededRandom(turn, "asked"))); return greedy.choose(p, rng); } };
  playGame(table(asked, players), seedsFor(players, players));
  return canonicalJson(moves);
}

test("every released agent still plays exactly as when it was released", () => {
  assert.equal(new Set(AGENTS.map(agentId)).size, AGENTS.length);
  for (const agent of AGENTS) {
    const hash = createHash("sha256");
    for (const players of [2, 3, 4, 5]) hash.update(agent.config && "gap" in agent.config ? someMoves(agent, players) : canonicalJson(playGame(table(agent, players), seedsFor(players, players))));
    const file = `fixtures/agents/${agentId(agent)}.sha256`, now = hash.digest("hex");
    assert.ok(existsSync(file), `${file} is missing. This version plays ${now}`);
    assert.equal(now, readFileSync(file, "utf8").trim(), `${agentId(agent)} plays differently. Give the change a new version`);
    assert.ok(file in JSON.parse(readFileSync("locks.json", "utf8")), `${file} is not locked`);
  }
});

test("the independent checker accepts games played by agents", async () => {
  const games = Array.from({ length: 12 }, (_, seed) => playGame(table(random, 2 + (seed % 4)), seedsFor(seed, 2 + (seed % 4))));
  const valid = new Ajv({ strict: false }).compile(JSON.parse(readFileSync("schemas/game-record.schema.json", "utf8")));
  for (const g of games) { assert.ok(valid(g), JSON.stringify(valid.errors)); assert.deepEqual(recordProblems(g), []); }
  assert.deepEqual(await checkerReport(games), []);
});

test("the same seeds give the same game, and agents never change the tiles", () => {
  const first: Agent = { name: "first", version: 1, choose: (p) => legalMoves(p)[0]! };
  const a = playGame([random, random], { tiles: 7, agents: [1, 2] });
  assert.deepEqual(playGame([random, random], { tiles: 7, agents: [1, 2] }), a);
  assert.deepEqual(playGame([first, random], { tiles: 7, agents: [1, 2] }).deck, a.deck);
  assert.notDeepEqual(playGame([random, random], { tiles: 7, agents: [1, 3] }).turns, a.turns);
  assert.notDeepEqual(playGame([random, random], { tiles: 8, agents: [1, 2] }).deck, a.deck);
});

test("each seat has its own random stream", () => {
  const drawn: number[][] = [[], []];
  const spy = (seat: number, draws: number): Agent => ({ name: "spy", version: 1, choose: (p, rng) => { for (let i = 0; i < draws; i++) drawn[seat]!.push(rng()); return legalMoves(p)[0]!; } });
  playGame([spy(0, 1), spy(1, 1)], { tiles: 1, agents: [5, 5] });
  const [zero, one] = [drawn[0]!, drawn[1]!];
  assert.notDeepEqual(zero.slice(0, 5), one.slice(0, 5)); // Even with equal seeds.
  drawn[0] = []; drawn[1] = [];
  playGame([spy(0, 9), spy(1, 1)], { tiles: 1, agents: [5, 5] });
  assert.deepEqual(drawn[1], one); // Seat 0 used nine times as many numbers.
});

test("an agent sees which tiles are left, but not their order", () => {
  const seen: { tile: number; unseen: readonly number[] }[] = [];
  const spy: Agent = { name: "spy", version: 1, choose: (p) => { seen.push(p); assert.deepEqual(Object.keys(p).sort(), ["game", "tile", "unseen"]); return legalMoves(p)[0]!; } };
  const record = playGame([spy, spy], { tiles: 41, agents: [0, 0] });
  assert.equal(record.turns[1]!.discarded.length, 1); // This deck has a tile that fits nowhere.
  let drawn = 0;
  record.turns.forEach((turn, i) => {
    drawn += turn.discarded.length + 1;
    const left = record.deck.slice(drawn);
    assert.equal(TILES[seen[i]!.tile]!.id, turn.tile);
    assert.deepEqual(seen[i]!.unseen, TILES.map((t) => left.filter((id) => id === t.id).length));
  });
});

test("an agent that leaves a trial move on the board, or plays an illegal one, is stopped", () => {
  const messy: Agent = { name: "messy", version: 1, choose: (p) => { const m = legalMoves(p)[0]!; p.game.place(p.tile, m.cell, m.rotation); return m; } };
  const messier: Agent = { ...messy, choose: (p) => { const m = messy.choose(p, () => 0); p.game.finishTurn(); return m; } };
  const cheat: Agent = { ...messy, choose: (p) => ({ ...legalMoves(p)[0]!, cell: cellOf(0, 0) }) };
  for (const agent of [messy, messier]) assert.throws(() => playGame([agent, random], { tiles: 1, agents: [0, 0] }), /messy@1 did not undo/);
  assert.throws(() => playGame([cheat, random], { tiles: 1, agents: [0, 0] }), /illegal placement/);
});

test("legal moves equal a search over every cell, rotation and segment, and leave no trace (T2 to T4, M1 to M3)", () => {
  let checked = 0;
  const careful: Agent = {
    name: "careful", version: 1,
    choose(p, rng) {
      const before = canonicalJson(turnState(p.game, 0));
      const moves = legalMoves(p);
      assert.equal(canonicalJson(turnState(p.game, 0)), before);
      if (rng() < 0.15) {
        const { game } = p, seen = new Set<string>(), all: string[] = [];
        const reach = p.game.land.cells.length;
        const edges = TILES[p.tile]!;
        for (let x = -reach; x <= reach; x++) for (let y = -reach; y <= reach; y++) for (let rotation = 0; rotation < 4; rotation++) {
          const cell = cellOf(x, y);
          if (!game.land.board.canPlace(p.tile, cell, rotation)) continue;
          // Rotations that look the same count once. Full symmetry has a period of 1, half symmetry of 2.
          const looks = JSON.stringify([cell, turned(edges, rotation)]);
          if (seen.has(looks)) continue;
          seen.add(looks);
          game.place(p.tile, cell, rotation);
          all.push(`${cell} ${rotation} ${NO_MEEPLE}`);
          for (let s = 0; s < 72 * 8; s++) if (game.canClaim(s)) all.push(`${cell} ${rotation} ${s}`);
          game.undo();
        }
        assert.deepEqual(moves.map((m) => `${m.cell} ${m.rotation} ${m.claim}`).sort(), all.sort());
        checked++;
      }
      return pick(moves, rng);
    },
  };
  for (let seed = 0; seed < 4; seed++) playGame(table(careful, 2 + seed), seedsFor(seed, 2 + seed));
  assert.ok(checked > 20);
});

/** A tile's look after turning: the kind of each side and which sides belong together. */
function turned(tile: (typeof TILES)[number], rotation: number): string[] {
  const sides = "NESW";
  const label = (side: string) => {
    const city = tile.cities.findIndex((c) => c.sides.includes(side as "N")), road = tile.roads.findIndex((r) => r.sides.includes(side as "N"));
    const together = (city >= 0 ? tile.cities[city]!.sides : road >= 0 ? tile.roads[road]!.sides : []).map((s) => sides[(sides.indexOf(s) + rotation) % 4]).sort().join("");
    return `${city >= 0 ? "c" : road >= 0 ? "r" : "f"}${together}`;
  };
  return [0, 1, 2, 3].map((i) => label(sides[(i - rotation + 4) % 4]!));
}

test("picks are even, and the random agent uses every kind of move", () => {
  const rng = seededRandom(1, "test"), counts = Array<number>(7).fill(0);
  for (let i = 0; i < 70_000; i++) counts[pick([0, 1, 2, 3, 4, 5, 6], rng)]!++;
  // Chi-squared with 6 degrees of freedom: 22.5 is passed by chance once in 1,000 seeds.
  assert.ok(counts.reduce((sum, n) => sum + (n - 10_000) ** 2 / 10_000, 0) < 22.5, String(counts));
  const draws = [(2 ** 32 - 1) / 2 ** 32, 0.5]; // The first would favor item 0, so it is drawn again.
  assert.equal(pick([0, 1, 2], () => draws.shift()!), 2 ** 31 % 3);
  assert.throws(() => pick([], rng));
  const kinds = new Set(Array.from({ length: 5 }, (_, s) => playGame([random, random], seedsFor(s, 2))).flatMap((g) => g.turns.map((t) => t.meeple?.[0] ?? "none")));
  assert.deepEqual([...kinds].sort(), ["c", "f", "m", "none", "r"]);
});
