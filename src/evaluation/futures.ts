// Estimates who will win by playing the rest of the game many times with shuffled tiles.
import { instinctive } from "../agents/thinkers.ts";
import { winShares } from "../engine/game.ts";
import { type Random, shuffled } from "../engine/random.ts";
import type { Rebuilt } from "./position.ts";

export interface Forecast {
  futures: number;
  /** For each player: share of the futures won (a tie is split), and the average, low (10%) and high (90%) final score. */
  players: { win: number; points: number; low: number; high: number }[];
  /** Final scores if the game ended now. */
  now: number[];
}

/** Final scores of one possible rest of the game, by engine seat. Every seat plays like `instinct`. Leaves the game as it was. */
export function oneFuture({ game, unseen }: Rebuilt, random: Random): number[] {
  const left = [...unseen], bag = shuffled(left.flatMap((n, type) => Array<number>(n).fill(type)), random);
  let played = 0;
  for (const tile of bag) {
    left[tile]!--;
    if (!game.land.board.hasPlacement(tile)) continue;
    const { cell, rotation, claim } = instinctive.choose({ game, tile, unseen: left }, random);
    game.place(tile, cell, rotation); game.finishTurn(claim);
    played++;
  }
  game.finishGame();
  const scores = [...game.scores];
  game.undo();
  while (played--) { game.undo(); game.undo(); }
  return scores;
}

/** Turns the final scores of many futures into a forecast for each player. */
export function forecast({ game, seatOf }: Rebuilt, finals: readonly number[][]): Forecast {
  if (!finals.length) throw new Error("a forecast needs at least one future");
  const shares = finals.map(winShares), mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  game.finishGame();
  const now = seatOf.map((s) => game.scores[s]!);
  game.undo();
  return {
    futures: finals.length, now,
    players: seatOf.map((s) => {
      const points = finals.map((f) => f[s]!).sort((a, b) => a - b), at = (share: number) => points[Math.round(share * (points.length - 1))]!;
      return { win: mean(shares.map((x) => x[s]!)), points: mean(points), low: at(0.1), high: at(0.9) };
    }),
  };
}
