// Greedy is the reference. The next three each change one of its weights, so a difference has one cause.
import { heuristic } from "./heuristic.ts";

/** Takes the most points it would have if the game ended now. */
export const greedy = heuristic("greedy", 1, { promise: 0, meeple: 0, rival: 0 });
/** Keeps meeples in hand unless using one pays enough. */
export const saver = heuristic("saver", 1, { promise: 0, meeple: 5, rival: 0 });
/** Invests in large cities and in monasteries that are not finished yet. */
export const builder = heuristic("builder", 1, { promise: 1, meeple: 0, rival: 0 });
/** Cares as much about holding back the strongest opponent as about its own points. */
export const blocker = heuristic("blocker", 1, { promise: 0, meeple: 0, rival: 1 });
/** All three ideas together. */
export const balanced = heuristic("balanced", 1, { promise: 1, meeple: 5, rival: 1 });
