// Saves the replays shown on the site: the first game of the first deck of each run, so nobody picked them by how they look.
//   node scripts/replays.ts
import { writeFileSync, readFileSync } from "node:fs";
import { AGENTS } from "../src/agents/index.ts";
import { playGame } from "../src/experiments/play.ts";
import { type Experiment, pairings } from "../src/experiments/schedule.ts";
import { REPLAYS } from "../src/viewer/games.ts";

await Promise.all(REPLAYS.filter((r) => r.run).map(async ({ name, run }) => {
  const e: Experiment = JSON.parse(readFileSync(`experiments/${run}.json`, "utf8")), { seeds, seats } = pairings(e, e.tileSeeds.first)[0]!;
  const record = playGame(seats.map((i) => AGENTS.find((a) => a.name === e.agents[i]!.name && a.version === e.agents[i]!.version)!), seeds);
  writeFileSync(`data/replays/${name}.json`, `${JSON.stringify(record)}\n`);
  console.log(`${name}: ${record.agents.map((a, i) => `${a.name} ${record.finalScores[i]}`).join(", ")}`);
}));
