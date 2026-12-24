// Runs an experiment described by a file in experiments/. Run it again to continue after an interruption.
//   npm run experiment -- experiments/<id>.json
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { Ajv } from "ajv";
import { newManifest, runExperiment } from "../src/experiments/run.ts";
import type { Experiment } from "../src/experiments/schedule.ts";

const stop = (message: string): never => { console.error(message); process.exit(1); };
const file = process.argv[2] ?? stop("usage: npm run experiment -- experiments/<id>.json");
const experiment: Experiment = JSON.parse(readFileSync(file, "utf8"));
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();

const commit = git("rev-parse", "HEAD");
const valid = new Ajv({ strict: false }).compile(JSON.parse(readFileSync("schemas/run-manifest.schema.json", "utf8")));
if (!valid({ ...newManifest(experiment, commit), ...experiment })) stop(`${file}: ${JSON.stringify(valid.errors, null, 2)}`);
if (basename(file) !== `${experiment.id}.json`) stop(`${file} must be named after its id, ${experiment.id}`);
// The saved commit must be the code that really ran, and must still exist later.
if (git("status", "--porcelain", "--", "src", "data", "package-lock.json", file)) stop("commit your changes first, so that the run names the code it used");
if (["test", "confirmation"].includes(experiment.purpose) && spawnSync("git", ["merge-base", "--is-ancestor", commit, "origin/main"]).status !== 0) stop(`${experiment.purpose} runs need code that is merged into main`);

const started = performance.now();
try {
  const manifest = await runExperiment(experiment, commit, { progress: (done, blocks) => process.stdout.write(`\r${done} of ${blocks} blocks`) });
  console.log(`\n${manifest.id} is final after ${((performance.now() - started) / 1000).toFixed(1)} s: ${manifest.files![0]!.sha256}`);
} catch (error) {
  stop(`\n${(error as Error).message}`);
}
