// How well do forecasts match what happened?   node scripts/forecast-test.ts AGENT PLAYERS FIRST_DECK GAMES [FUTURES]
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { AGENTS } from "../src/agents/index.ts";
import { winShares } from "../src/engine/game.ts";
import { seededRandom } from "../src/engine/random.ts";
import { forecast, oneFuture } from "../src/evaluation/futures.ts";
import { type TablePosition, rebuild } from "../src/evaluation/position.ts";
import { simulate } from "../src/experiments/play.ts";
import { turnState } from "../src/formats/state.ts";

const AFTER = [18, 36, 54];
interface Row { deck: number; after: number; win: number; won: number; points: number; scored: number; ms: number }

function judgeGame(name: string, players: number, deck: number, futures: number): Row[] {
  const agent = AGENTS.filter((a) => a.name === name).at(-1)!, seen: { after: number; table: TablePosition }[] = [];
  const seeds = { tiles: deck, agents: Array.from({ length: players }, (_, i) => Math.floor(seededRandom(deck, `forecast seat ${i}`)() * 2 ** 32)) };
  const { game } = simulate(Array(players).fill(agent), seeds, (now) => {
    if (!AFTER.includes(now.turn)) return;
    const { tiles, meeples } = turnState(now, 0);
    seen.push({ after: now.turn, table: { scores: [...now.scores], next: now.player, tiles, meeples } });
  });
  const shares = winShares(game.scores);
  return seen.flatMap(({ after, table }) => {
    const rebuilt = rebuild(table), random = seededRandom(deck, `forecast ${after}`), started = performance.now();
    const finals = Array.from({ length: futures }, () => oneFuture(rebuilt, random)), ms = performance.now() - started;
    return forecast(rebuilt, finals).players.map((p, i) => ({ deck, after, win: p.win, won: shares[i]!, points: p.points, scored: game.scores[i]!, ms }));
  });
}

if (isMainThread) {
  const [name = "instinct", players = "2", first = "900000", games = "40", futures = "200"] = process.argv.slice(2), started = performance.now();
  let next = Number(first);
  const end = next + Number(games), rows: Row[] = [];
  await Promise.all(Array.from({ length: Math.min(Number(games), Math.max(1, availableParallelism() - 4)) }, () => new Promise<void>((done, fail) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: [name, Number(players), Number(futures)] });
    const give = () => (next < end ? worker.postMessage(next++) : void worker.terminate().then(() => done()));
    worker.on("message", (r: Row[]) => { rows.push(...r); give(); }).on("error", fail);
    give();
  })));
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length, percent = (x: number) => `${(100 * x).toFixed(1)}%`;
  const gap = (list: Row[]) => Array.from({ length: 10 }, (_, g) => list.filter((r) => Math.min(9, Math.floor(r.win * 10)) === g)).filter((g) => g.length)
    .map((g) => ({ n: g.length, said: mean(g.map((r) => r.win)), won: mean(g.map((r) => r.won)) }));
  const total = (list: Row[]) => gap(list).reduce((sum, g) => sum + (g.n / list.length) * Math.abs(g.said - g.won), 0);
  console.log(`${name} x${players}, ${games} games from deck ${first}, ${futures} futures, ${((performance.now() - started) / 1000).toFixed(0)} s`);
  for (const g of gap(rows)) console.log(`  said ${percent(g.said).padStart(6)}  won ${percent(g.won).padStart(6)}  (${g.n})`);
  for (const after of [0, ...AFTER]) {
    const list = after ? rows.filter((r) => r.after === after) : rows, brier = (f: (r: Row) => number) => mean(list.map((r) => (f(r) - r.won) ** 2));
    console.log(`  ${after ? `after ${after}` : "all"}: gap ${percent(total(list))}, Brier ${brier((r) => r.win).toFixed(3)} against ${brier(() => 1 / Number(players)).toFixed(3)}, points off by ${mean(list.map((r) => Math.abs(r.points - r.scored))).toFixed(1)} (bias ${mean(list.map((r) => r.points - r.scored)).toFixed(1)}), ${mean(list.map((r) => r.ms / Number(futures))).toFixed(1)} ms per future`);
  }
} else {
  const [name, players, futures] = workerData as [string, number, number];
  parentPort!.on("message", (deck: number) => parentPort!.postMessage(judgeGame(name, players, deck, futures)));
}
