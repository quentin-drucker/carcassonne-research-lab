// Decides which games an experiment consists of. Every group of agents meets on every deck, once in each seat rotation.
import type { Agent } from "../agents/agent.ts";
import { AGENTS, agentId } from "../agents/index.ts";
import { seededRandom, shuffled } from "../engine/random.ts";
import { stateHash } from "../formats/canonical.ts";
import { turnState } from "../formats/state.ts";
import { type Seeds, simulate } from "./play.ts";

export const PURPOSES = ["pilot", "tuning", "test", "confirmation"] as const;

export interface Experiment {
  id: string;
  question: string;
  purpose: (typeof PURPOSES)[number];
  ruleset: string;
  /** The entrants. The same agent may enter twice. */
  agents: { name: string; version: number }[];
  playersPerGame: number;
  tileSeeds: { first: number; count: number };
}

/** Tile seeds per purpose. Each purpose has its own million, so a deck used for tuning can never appear in a test. */
export const SEEDS_PER_PURPOSE = 1_000_000;

export interface Pairing {
  seeds: Seeds;
  /** The entrant in each seat, by its place in the list of agents. */
  seats: number[];
}

/** One finished game. The seeds and seats are enough to replay it. */
export interface Result {
  deck: number;
  seats: number[];
  scores: number[];
  finalHash: string;
}

export function experimentProblems(e: Experiment): string[] {
  const problems: string[] = [];
  const { first, count } = e.tileSeeds, start = PURPOSES.indexOf(e.purpose) * SEEDS_PER_PURPOSE;
  if (first < start || first + count > start + SEEDS_PER_PURPOSE) problems.push(`tile seeds for ${e.purpose} runs go from ${start} to ${start + SEEDS_PER_PURPOSE - 1}`);
  if (e.agents.length < e.playersPerGame) problems.push(`${e.playersPerGame} players need at least as many agents`);
  if (e.ruleset !== "base-v1") problems.push(`unknown ruleset ${e.ruleset}`);
  for (const a of e.agents) if (!AGENTS.some((b) => a.name === b.name && a.version === b.version)) problems.push(`unknown agent ${a.name}@${a.version}. Known: ${AGENTS.map(agentId).join(", ")}`);
  return problems;
}

/** Every way to choose `size` entrants out of `n`, in order. */
function groups(n: number, size: number, from = 0): number[][] {
  if (size === 0) return [[]];
  return Array.from({ length: Math.max(0, n - from) }, (_, i) => from + i).flatMap((i) => groups(n, size - 1, i + 1).map((rest) => [i, ...rest]));
}

/** All games on one deck. Together they are one sample, because they share their luck. */
export function pairings(e: Experiment, deck: number): Pairing[] {
  // An entrant keeps its seed on this deck, whoever it meets.
  const own = e.agents.map((_, i) => seededRandom(deck, `entrant ${i}`)() * 2 ** 32);
  return groups(e.agents.length, e.playersPerGame).flatMap((group) => {
    // Rotating never changes who sits after whom, so that order is drawn at random for each deck.
    const order = shuffled(group, seededRandom(deck, `seating ${group}`));
    return order.map((_, shift) => {
      const seats = order.map((_, seat) => order[(seat + shift) % order.length]!);
      return { seeds: { tiles: deck, agents: seats.map((i) => own[i]!) }, seats };
    });
  });
}

export function playDeck(e: Experiment, deck: number): Result[] {
  const agents: Agent[] = e.agents.map((a) => AGENTS.find((b) => a.name === b.name && a.version === b.version)!);
  return pairings(e, deck).map(({ seeds, seats }) => {
    const { game } = simulate(seats.map((i) => agents[i]!), seeds);
    return { deck, seats, scores: [...game.scores], finalHash: stateHash(turnState(game, 0)) };
  });
}
