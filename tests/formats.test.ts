import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Ajv } from "ajv";
import { START_TILE, TILES } from "../src/engine/tiles.ts";
import { canonicalJson, stateHash } from "../src/formats/canonical.ts";
import { recordProblems, type GameRecord } from "../src/formats/record.ts";

const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const ajv = new Ajv({ strict: false });
const check = (name: string) => ajv.compile(read(`schemas/${name}.schema.json`));
const HASH = "0".repeat(64);

/** Right shape only: tiles are laid in a line without checking that they fit. */
function sampleRecord(): GameRecord {
  const deck = TILES.flatMap((t) => Array<string>(t.count - (t.id === START_TILE ? 1 : 0)).fill(t.id));
  return {
    format: "game-record/1", ruleset: "base-v1", seeds: { tiles: 1, agents: [1, 2] },
    agents: [{ name: "random", version: 1 }, { name: "random", version: 1 }],
    deck,
    turns: deck.map((tile, i) => ({ player: i % 2, discarded: [], tile, x: i + 1, y: 0, rotation: 0, meeple: null, stateHash: HASH })),
    endDiscards: [], finalScores: [0, 0], finalHash: HASH,
  };
}
const manifest = () => ({
  format: "run-manifest/1", id: "seat-advantage", status: "incomplete", question: "R1", purpose: "pilot", ruleset: "base-v1",
  agents: [{ name: "random", version: 1 }, { name: "random", version: 1 }], playersPerGame: 2,
  tileSeeds: { first: 0, count: 100 }, codeCommit: "a".repeat(40), startedAt: "2026-12-23T12:00:00Z",
});
const state = () => ({
  format: "turn-state/1", turn: 0, final: false, deckLeft: 71, scores: [0, 0], supply: [7, 7],
  tiles: [{ tile: START_TILE, x: 0, y: 0, rotation: 0 }], meeples: [],
  features: [{ kind: "city", x: 0, y: 0, segment: "c0", tiles: 1, pennants: 0, complete: false, completedCities: 0, meeples: [0, 0] }],
});

test("tile set and ruleset files are valid", () => {
  assert.ok(check("tile-set")(read("data/tiles/base-v1.json")));
  assert.ok(check("ruleset")(read("data/rulesets/base-v1.json")));
});

test("ruleset rejects a missing or misspelled rule", () => {
  const { meeplesPerPlayer, ...missing } = read("data/rulesets/base-v1.json");
  assert.equal(check("ruleset")(missing), false);
  assert.equal(check("ruleset")({ ...missing, meeplesPerPlayer, meeples: 7 }), false);
});

test("game record accepts a valid example and rejects broken ones", () => {
  const valid = check("game-record");
  assert.ok(valid(sampleRecord()), JSON.stringify(valid.errors));
  assert.deepEqual(recordProblems(sampleRecord()), []);

  const badShape: ((r: GameRecord) => void)[] = [
    (r) => (r.turns[0]!.rotation = 4),
    (r) => (r.turns[0]!.meeple = "x0"),
    (r) => (r.finalHash = "abc"),
    (r) => delete (r as Partial<GameRecord>).deck,
  ];
  for (const breakIt of badShape) {
    const record = sampleRecord();
    breakIt(record);
    assert.equal(valid(record), false, breakIt.toString());
  }

  const badContent: [RegExp, (r: GameRecord) => void][] = [
    [/deck is not/, (r) => (r.deck[0] = "road-crossing")],
    [/do not follow/, (r) => r.turns.pop()],
    [/do not follow/, (r) => (r.turns[3]!.discarded = ["monastery"])],
    [/wrong player/, (r) => (r.turns[1]!.player = 0)],
    [/already used/, (r) => (r.turns[1]!.x = 1)],
    [/already used/, (r) => (r.turns[0]!.x = 0)],
    [/no segment/, (r) => (r.turns[0]!.meeple = "c0")],
    [/one seed/, (r) => r.seeds.agents.pop()],
    [/32-bit/, (r) => (r.seeds.tiles = 2 ** 32)],
    [/do not follow/, (r) => { r.turns = []; r.endDiscards = [r.deck.join()]; }],
    [/deck is not/, (r) => (r.deck = [r.deck.join()])],
  ];
  for (const [message, breakIt] of badContent) {
    const record = sampleRecord();
    breakIt(record);
    assert.match(recordProblems(record).join("\n"), message);
  }
});

test("run manifest separates incomplete from final runs", () => {
  const valid = check("run-manifest");
  const files = [{ path: "games.jsonl", sha256: HASH }];
  assert.ok(valid(manifest()), JSON.stringify(valid.errors));
  assert.ok(valid({ ...manifest(), status: "final", files }));
  assert.equal(valid({ ...manifest(), status: "final" }), false);
  assert.equal(valid({ ...manifest(), files }), false);
  assert.equal(valid({ ...manifest(), codeCommit: "main" }), false);
});

test("turn state accepts a valid example and rejects a broken one", () => {
  const valid = check("turn-state");
  assert.ok(valid(state()), JSON.stringify(valid.errors));
  assert.equal(valid({ ...state(), scores: [1.5, 0] }), false);
});

test("canonical JSON has one fixed form, for other languages to match", () => {
  assert.equal(canonicalJson({ b: [1, null], a: { d: "x", c: true } }), '{"a":{"c":true,"d":"x"},"b":[1,null]}');
  assert.equal(stateHash({ b: 1, a: 2 }), stateHash({ a: 2, b: 1 }));
  assert.equal(stateHash(state()), "3d0bcebbeece0713ab876d48fd8b25c2eb7e60ce302cd3b478eabcec8c7dc865");
  assert.throws(() => canonicalJson({ a: 0.5 }));
});
