// Measures whether each strategy behaves as its name says, against greedy as the reference.
//   node scripts/agent-behavior.ts [decks=1000]
// Every agent plays the same opponent on the same decks from both seats. One deck is one sample.
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { type Agent } from "../src/agents/agent.ts";
import { AGENTS, agentId } from "../src/agents/index.ts";
import { random } from "../src/agents/random.ts";
import { greedy } from "../src/agents/strategies.ts";
import { simulate } from "../src/experiments/play.ts";

export interface Behavior {
  /** Share of wins. A tie counts half. */
  wins: number;
  points: number;
  opponentPoints: number;
  /** Meeples in hand, averaged over the game's turns. */
  freeMeeples: number;
  /** Points per turn in which it scored at all, before final scoring. */
  payoff: number;
}

/** Averages of the two games on one deck. */
export function behavior(agent: Agent, opponent: Agent, deck: number): Behavior {
  const sum: Behavior = { wins: 0, points: 0, opponentPoints: 0, freeMeeples: 0, payoff: 0 };
  for (const seat of [0, 1]) {
    let turns = 0, free = 0, last = 0, paid = 0, scored = 0;
    const seats = seat === 0 ? [agent, opponent] : [opponent, agent];
    const { game } = simulate(seats, { tiles: deck, agents: seat === 0 ? [1, 2] : [2, 1] }, (now) => {
      turns++;
      free += now.supply[seat]!;
      const gain = now.scores[seat]! - last;
      if (gain) { paid += gain; scored++; }
      last += gain;
    });
    const [mine, theirs] = [game.scores[seat]!, game.scores[1 - seat]!];
    sum.wins += (mine > theirs ? 1 : mine === theirs ? 0.5 : 0) / 2;
    sum.points += mine / 2;
    sum.opponentPoints += theirs / 2;
    sum.freeMeeples += free / turns / 2;
    sum.payoff += (scored ? paid / scored : 0) / 2;
  }
  return sum;
}

/** Mean and half the width of its 95% interval, for many independent samples. */
export function mean(values: number[]): [mean: number, margin: number] {
  const m = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((a, b) => a + (b - m) ** 2, 0) / (values.length - 1);
  return [m, 1.96 * Math.sqrt(variance / values.length)];
}

// Pilot decks beyond those any experiment uses.
const FIRST = 900_000;
if (!isMainThread && workerData?.behavior) {
  const { agent, against, first, count } = workerData;
  const find = (id: string) => AGENTS.find((a) => agentId(a) === id)!;
  parentPort!.postMessage(Array.from({ length: count }, (_, i) => behavior(find(agent), find(against), first + i)));
} else if (isMainThread && import.meta.main) {
  const decks = Number(process.argv[2] ?? 1000);
  const jobs = [random, greedy].flatMap((against) => AGENTS.map((agent) => ({ agent: agentId(agent), against: agentId(against) })));
  const parts = jobs.flatMap((job) => Array.from({ length: Math.ceil(decks / 50) }, (_, i) => ({ ...job, behavior: true, first: FIRST + i * 50, count: Math.min(50, decks - i * 50) })));
  const found = new Map<string, Behavior[]>();
  const queue = [...parts];
  await Promise.all(Array.from({ length: Math.max(1, Math.min(16, availableParallelism() - 4)) }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const { agent, against, first } = job;
      const rows = await new Promise<Behavior[]>((resolve, reject) => new Worker(new URL(import.meta.url), { workerData: job }).on("message", resolve).on("error", reject));
      const all = found.get(`${agent} ${against}`) ?? found.set(`${agent} ${against}`, Array(decks)).get(`${agent} ${against}`)!;
      rows.forEach((r, i) => (all[first - FIRST + i] = r));
    }
  }));
  const show = ([m, margin]: [number, number], digits: number) => `${m.toFixed(digits)} ± ${margin.toFixed(digits)}`;
  for (const against of [random, greedy].map(agentId)) {
    console.log(`\nAgainst ${against}, ${decks} decks, both seats. After the slash: difference from greedy@1 on the same decks.\n`);
    console.log("| Agent | Wins | Points | Opponent's points | Free meeples | Points per scoring turn |\n|---|---|---|---|---|---|");
    const reference = found.get(`${agentId(greedy)} ${against}`)!;
    for (const agent of AGENTS.map(agentId)) {
      const rows = found.get(`${agent} ${against}`)!;
      const cell = (key: keyof Behavior, digits: number) => `${show(mean(rows.map((r) => r[key])), digits)} / ${show(mean(rows.map((r, i) => r[key] - reference[i]![key])), digits)}`;
      console.log(`| ${agent} | ${cell("wins", 3)} | ${cell("points", 1)} | ${cell("opponentPoints", 1)} | ${cell("freeMeeples", 2)} | ${cell("payoff", 2)} |`);
    }
  }
}
