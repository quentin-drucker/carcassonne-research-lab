import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { appendFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { Ajv } from "ajv";
import { AGENTS } from "../src/agents/index.ts";
import { playGame } from "../src/experiments/play.ts";
import { type Manifest, runExperiment } from "../src/experiments/run.ts";
import { type Experiment, type Result, experimentProblems, pairings, playDeck } from "../src/experiments/schedule.ts";

const RANDOM = { name: "random", version: 2 };
const COMMIT = "a".repeat(40);
const experiment = (change: Partial<Experiment> = {}): Experiment => ({ id: "trial", question: "test", purpose: "pilot", ruleset: "base-v1", agents: [RANDOM, RANDOM], playersPerGame: 2, tileSeeds: { first: 0, count: 60 }, ...change });
const root = mkdtempSync(join(tmpdir(), "runs-"));
after(() => rmSync(root, { recursive: true }));
let made = 0;
const place = () => join(root, String(made++));
const raw = (folder: string) => join(folder, "raw", "trial.jsonl");
const read = (file: string) => readFileSync(file, "utf8");
const manifestOf = (folder: string): Manifest => JSON.parse(read(join(folder, "trial.json")));

test("a run killed halfway and continued gives the same games as one never interrupted", async () => {
  const long = experiment({ tileSeeds: { first: 0, count: 1000 } }), [whole, broken] = [place(), place()];
  const program = `import { runExperiment } from ${JSON.stringify(new URL("../src/experiments/run.ts", import.meta.url).href)};
    await runExperiment(${JSON.stringify(long)}, "${COMMIT}", { folder: ${JSON.stringify(broken)}, workers: 1, progress: (done) => console.log(done) });`;
  const file = join(root, "halfway.mjs");
  writeFileSync(file, program);
  const child = spawn(process.execPath, [file]);
  child.stderr.pipe(process.stderr);
  child.stdout.on("data", (text) => { if (parseInt(String(text).trim().split("\n").at(-1)!) >= 2) child.kill("SIGKILL"); });
  await once(child, "close");
  assert.equal(manifestOf(broken).status, "incomplete");
  assert.ok(!existsSync(raw(broken)));
  const kept = readdirSync(join(broken, "raw", "trial")).filter((f) => f.endsWith(".jsonl")).length;
  assert.ok(kept >= 2 && kept < 40, `${kept} blocks`);

  const steps: number[] = [];
  const [a, b] = await Promise.all([runExperiment(long, COMMIT, { folder: broken, workers: 3, progress: (done) => steps.push(done) }), runExperiment(long, COMMIT, { folder: whole, workers: 2 })]);
  assert.equal(steps[0], kept); // The finished blocks were not played again.
  assert.equal(read(raw(broken)), read(raw(whole)));
  assert.deepEqual({ ...a, startedAt: "" }, { ...b, startedAt: "" });
  const decks = read(raw(whole)).trim().split("\n").map((line) => (JSON.parse(line) as Result).deck);
  assert.deepEqual(decks, Array.from({ length: 2000 }, (_, i) => i >> 1));
  assert.deepEqual(readdirSync(join(broken, "raw")), ["trial.jsonl"]);
  const valid = new Ajv({ strict: false }).compile(JSON.parse(read("schemas/run-manifest.schema.json")));
  assert.ok(valid(manifestOf(broken)), JSON.stringify(valid.errors));
});

test("continuing with other settings or other code is refused", async () => {
  const folder = place();
  await runExperiment(experiment(), COMMIT, { folder, workers: 1 });
  const { files: _, ...started } = manifestOf(folder);
  writeFileSync(join(folder, "trial.json"), JSON.stringify({ ...started, status: "incomplete" }));
  rmSync(raw(folder));
  const other: Partial<Experiment>[] = [{ question: "x" }, { purpose: "tuning", tileSeeds: { first: 1_000_000, count: 60 } }, { agents: [RANDOM, RANDOM, RANDOM] }, { tileSeeds: { first: 0, count: 61 } }, { tileSeeds: { first: 1, count: 60 } }];
  for (const change of other) await assert.rejects(runExperiment(experiment(change), COMMIT, { folder }), /other settings or other code/, JSON.stringify(change));
  await assert.rejects(runExperiment(experiment(), "b".repeat(40), { folder }), /other settings or other code/);
  assert.ok(!existsSync(raw(folder)));
  assert.equal((await runExperiment(experiment(), COMMIT, { folder, workers: 1 })).status, "final");
});

test("a final run is never changed, only rebuilt when its games are missing", async () => {
  const folder = place(), manifestFile = join(folder, "trial.json");
  await runExperiment(experiment(), COMMIT, { folder, workers: 1 });
  const [manifest, games, time] = [read(manifestFile), read(raw(folder)), statSync(raw(folder)).mtimeMs];
  await runExperiment(experiment(), COMMIT, { folder });
  assert.equal(statSync(raw(folder)).mtimeMs, time);
  await assert.rejects(runExperiment(experiment({ tileSeeds: { first: 0, count: 80 } }), COMMIT, { folder }), /other settings/);

  rmSync(raw(folder));
  await runExperiment(experiment(), "b".repeat(40), { folder, workers: 1 }); // Newer code is fine if it plays the same games.
  assert.equal(read(raw(folder)), games);
  assert.equal(read(manifestFile), manifest);

  appendFileSync(raw(folder), " ");
  await assert.rejects(runExperiment(experiment(), COMMIT, { folder }), /changed after the run finished/);
  rmSync(raw(folder));
  writeFileSync(manifestFile, manifest.replace(/"sha256": "../, '"sha256": "zz'));
  await assert.rejects(runExperiment(experiment(), COMMIT, { folder, workers: 1 }), /no longer gives the same games/);
  assert.ok(!existsSync(raw(folder)));
});

test("missing games are noticed", async () => {
  const folder = place();
  const long = experiment({ tileSeeds: { first: 0, count: 50 } });
  await assert.rejects(runExperiment(long, COMMIT, { folder, workers: 1, progress: (done) => { if (done === 1) writeFileSync(join(folder, "raw", "trial", "0.jsonl"), ""); } }), /does not hold 100 games/);
  assert.equal(manifestOf(folder).status, "incomplete");
});

test("every group of agents meets on every deck, once in each seat rotation", () => {
  const four = experiment({ agents: Array(4).fill(RANDOM), playersPerGame: 3 });
  const orders = new Set<string>();
  for (let deck = 0; deck < 40; deck++) {
    const games = pairings(four, deck);
    assert.equal(games.length, 4 * 3);
    for (let entrant = 0; entrant < 4; entrant++) for (let seat = 0; seat < 3; seat++) assert.equal(games.filter((g) => g.seats[seat] === entrant).length, 3);
    for (const g of games) {
      assert.equal(new Set(g.seats).size, 3);
      assert.equal(g.seeds.tiles, deck);
      const start = g.seats.indexOf(Math.min(...g.seats));
      if (!g.seats.includes(3)) orders.add([0, 1, 2].map((i) => g.seats[(start + i) % 3]).join(""));
    }
    // An entrant keeps its own seed on this deck, whoever it meets.
    const seeds = new Map<number, Set<number>>();
    for (const g of games) g.seats.forEach((e, seat) => seeds.set(e, (seeds.get(e) ?? new Set()).add(g.seeds.agents[seat]!)));
    assert.deepEqual([...seeds.values()].map((s) => s.size), [1, 1, 1, 1]);
    assert.equal(new Set([...seeds.values()].flatMap((s) => [...s])).size, 4);
  }
  assert.deepEqual([...orders].sort(), ["012", "021"]); // Both ways around the table occur.
  assert.equal(pairings(experiment({ agents: Array(5).fill(RANDOM) }), 0).length, 10 * 2);
});

test("a stored result can be replayed as a full game record", () => {
  const e = experiment({ agents: [RANDOM, RANDOM, RANDOM], playersPerGame: 3 });
  const results: Result[] = playDeck(e, 9);
  pairings(e, 9).forEach(({ seeds, seats }, i) => {
    const record = playGame(seats.map(() => AGENTS.find((a) => a.name === "random")!), seeds);
    assert.deepEqual(results[i], { deck: 9, seats, scores: record.finalScores, finalHash: record.finalHash });
  });
});

test("settings that cannot work are refused, and purposes never share a deck", () => {
  assert.deepEqual(experimentProblems(experiment()), []);
  assert.deepEqual(experimentProblems(experiment({ purpose: "test", tileSeeds: { first: 2_000_000, count: 1_000_000 } })), []);
  for (const wrong of [{ purpose: "test" as const }, { tileSeeds: { first: 999_999, count: 2 } }, { playersPerGame: 3 }, { agents: [RANDOM, { name: "random", version: 1 }] }, { ruleset: "base-v2" }])
    assert.equal(experimentProblems(experiment(wrong)).length, 1, JSON.stringify(wrong));
});
