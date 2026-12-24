import { instinct, lookahead } from "./lookahead.ts";
import type { Judgment } from "./judgment.ts";

/** Tuned by self-play on tuning decks (docs/agents.md). */
export const TUNED: Judgment = { promise: 1.1, gap: 14.5, place: 7, meeple: 8.5, further: 0.87, back: 0.47, field: 0.37, rival: 1 };
const THINKING = { moves: 8, futures: 4, turns: 6 };

/** The tuned judgment, looking six turns ahead. */
export const expert = lookahead("expert", 1, TUNED, THINKING);
/** The expert with twice as many moves and futures to think about. */
export const master = lookahead("master", 1, TUNED, { moves: 16, futures: 8, turns: 6 });
/** The same judgment without looking ahead. */
export const instinctive = instinct("instinct", 1, TUNED);
/** Three experts that each lack one idea. Comparing them with the expert shows what that idea is worth. */
export const loner = lookahead("loner", 1, { ...TUNED, rival: 0 }, THINKING);
export const spender = lookahead("spender", 1, { ...TUNED, meeple: 0 }, THINKING);
export const realist = lookahead("realist", 1, { ...TUNED, promise: 0, field: 0 }, THINKING);
