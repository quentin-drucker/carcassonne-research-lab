// Runs an experiment on all cores. Finished blocks are kept, so an interrupted run continues where it stopped, and a finished run is never changed.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join } from "node:path";
import { Worker } from "node:worker_threads";
import { canonicalJson } from "../formats/canonical.ts";
import { type Experiment, experimentProblems, pairings } from "./schedule.ts";

export interface Manifest extends Experiment {
  format: "run-manifest/1";
  status: "incomplete" | "final";
  codeCommit: string;
  startedAt: string;
  files?: { path: string; sha256: string }[];
}

/** Most decks per block. Small runs use smaller blocks, so every core has work until the end. */
const MOST = 25;

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/** Writes a whole file or nothing, even if the program is stopped halfway. */
function save(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  const draft = `${path}.${process.pid}.tmp`;
  writeFileSync(draft, text);
  renameSync(draft, path);
}

/** What must be the same for a run to continue. */
const terms = ({ status: _, startedAt: __, files: ___, ...rest }: Manifest) => canonicalJson(rest);

export const newManifest = (e: Experiment, codeCommit: string): Manifest => ({
  format: "run-manifest/1", id: e.id, status: "incomplete", question: e.question, purpose: e.purpose, ruleset: e.ruleset,
  agents: e.agents, playersPerGame: e.playersPerGame, tileSeeds: e.tileSeeds, codeCommit, startedAt: new Date().toISOString(),
});

export interface RunOptions {
  /** Folder that holds `<id>.json` and `raw/`. */
  folder?: string;
  workers?: number;
  progress?: (done: number, blocks: number) => void;
}

/**
 * Starts, continues or rebuilds a run, and returns its final manifest.
 * If the run is already final, its raw games are only restored when missing, and only if they come out identical.
 */
export async function runExperiment(experiment: Experiment, codeCommit: string, { folder = "results", workers = Math.max(1, Math.min(16, availableParallelism() - 4)), progress = () => {} }: RunOptions = {}): Promise<Manifest> {
  const problems = experimentProblems(experiment);
  if (problems.length) throw new Error(problems.join("\n"));
  const manifestFile = join(folder, `${experiment.id}.json`), rawFile = join(folder, "raw", `${experiment.id}.jsonl`), blocks = join(folder, "raw", experiment.id);
  let manifest = newManifest(experiment, codeCommit);
  if (existsSync(manifestFile)) {
    const saved: Manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
    const final = saved.status === "final";
    // The checksum decides whether newer code still gives a final run's games.
    if (terms(final ? { ...saved, codeCommit } : saved) !== terms(manifest)) throw new Error(`${experiment.id} was started with other settings or other code. Use a new id`);
    if (final && existsSync(rawFile)) {
      if (sha256(readFileSync(rawFile, "utf8")) !== saved.files![0]!.sha256) throw new Error(`${rawFile} was changed after the run finished`);
      return saved;
    }
    manifest = saved;
  } else save(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);

  const { first, count } = experiment.tileSeeds, BLOCK = Math.min(MOST, Math.ceil(count / 200));
  const all = Array.from({ length: Math.ceil(count / BLOCK) }, (_, i) => ({ first: first + i * BLOCK, count: Math.min(BLOCK, count - i * BLOCK) }));
  const fileOf = (block: { first: number }) => join(blocks, `${block.first}.jsonl`);
  const todo = all.filter((b) => !existsSync(fileOf(b)));
  let done = all.length - todo.length;
  progress(done, all.length);
  await Promise.all(Array.from({ length: Math.min(workers, todo.length) }, () => new Promise<void>((resolve, reject) => {
    const worker = new Worker(new URL("worker.ts", import.meta.url), { workerData: experiment });
    let block = todo.shift();
    const next = () => (block ? worker.postMessage(block) : void worker.terminate().then(() => resolve()));
    worker.on("message", (lines: string) => {
      save(fileOf(block!), lines);
      progress(++done, all.length);
      block = todo.shift();
      next();
    });
    worker.on("error", reject);
    next();
  })));

  const games = all.map((b) => readFileSync(fileOf(b), "utf8")).join("");
  const expected = count * pairings(experiment, first).length;
  if (games.split("\n").length - 1 !== expected) throw new Error(`${blocks} does not hold ${expected} games. Delete that folder and run again`);
  const files = [{ path: `raw/${experiment.id}.jsonl`, sha256: sha256(games) }];
  if (manifest.status === "final" && manifest.files![0]!.sha256 !== files[0]!.sha256) throw new Error(`${experiment.id} no longer gives the same games. It ran on commit ${manifest.codeCommit}`);
  save(rawFile, games);
  if (manifest.status !== "final") {
    manifest = { ...manifest, status: "final", files };
    save(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
  }
  rmSync(blocks, { recursive: true });
  return manifest;
}
