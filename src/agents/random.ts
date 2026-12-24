import { type Agent, legalMoves, pick } from "./agent.ts";

/**
 * Every legal turn is equally likely, so it places a meeple whenever it has one more often than not.
 * Version 1 is the name in the locked reference games, which a test script played by another rule.
 */
export const random: Agent = { name: "random", version: 2, choose: (position, rng) => pick(legalMoves(position), rng) };
