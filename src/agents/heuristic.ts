// Players that look one turn ahead and value the position they would leave. They differ only in their weights.
import { NO_MEEPLE, type Game } from "../engine/game.ts";
import { type Agent, type Move, type Position, legalMoves, pick } from "./agent.ts";

export interface Weights {
  /** Value of the extra points that unfinished cities and monasteries would bring if completed. 0 ignores them. */
  promise: number;
  /** Points a free meeple is worth at the start of the game. Falls evenly to nothing at the last tile. */
  meeple: number;
  /** How much the strongest opponent's position counts against one's own. 1 counts both the same. */
  rival: number;
}

const DECK_SIZE = 71;

/**
 * A rough chance that `open` gaps get closed while `left` tiles remain. It is an assumption, not a measurement:
 * each gap closes with probability left / (left + 12), whatever happens at the others.
 */
export function closingChance(open: number, left: number): number {
  let chance = 1;
  for (let i = 0; i < open; i++) chance *= left / (left + 12);
  return chance;
}

/** Extra points each seat can expect from completing what it now holds. Roads and fields gain nothing by completion alone. */
export function promises(game: Game, left: number): number[] {
  const { land, owner } = game, seats = game.scores.length, extra = Array<number>(seats).fill(0);
  const done = new Set<number>();
  for (let segment = 0; segment < land.segmentLimit; segment++) {
    if (owner[segment]! < 0) continue;
    const kind = land.kind(segment), feature = land.feature(segment);
    if ((kind !== "city" && kind !== "monastery") || done.has(feature)) continue;
    done.add(feature);
    const tiles = land.tileCount(segment);
    // A completed city doubles in value. A completed monastery is worth 9 instead of 1 per tile so far.
    // Two of a monastery's gaps count as one, because any tile fills them.
    const gain = kind === "city" ? (tiles + land.pennants(segment)) * closingChance(land.openEnds(segment), left) : (9 - tiles) * closingChance(Math.ceil((9 - tiles) / 2), left);
    let most = 0;
    for (let seat = 0; seat < seats; seat++) most = Math.max(most, land.meeples(segment, seat));
    for (let seat = 0; seat < seats; seat++) if (land.meeples(segment, seat) === most) extra[seat]! += gain;
  }
  return extra;
}

/** Value of a finished turn for one seat. */
export function valueFor(game: Game, seat: number, left: number, weights: Weights): number {
  const extra = weights.promise ? promises(game, left) : null;
  const free = [...game.supply];
  game.finishGame(); // The score if the game ended now.
  const worth = game.scores.map((score, i) => score + (extra ? weights.promise * extra[i]! : 0) + (weights.meeple * free[i]! * left) / DECK_SIZE);
  game.undo();
  return worth[seat]! - weights.rival * Math.max(...worth.filter((_, i) => i !== seat));
}

/** The turns with the highest value. */
export function bestMoves(position: Position, weights: Weights): Move[] {
  const { game, tile, unseen } = position, seat = game.player, left = unseen.reduce((sum, n) => sum + n, 0);
  let best = -Infinity, moves: Move[] = [];
  for (const move of legalMoves(position)) {
    if (move.claim === NO_MEEPLE) {
      if (game.placed) game.undo();
      game.place(tile, move.cell, move.rotation); // The moves that follow claim on this same placement.
    }
    game.finishTurn(move.claim);
    const value = valueFor(game, seat, left, weights);
    game.undo();
    if (value > best + 1e-9) [best, moves] = [value, [move]];
    else if (value > best - 1e-9) moves.push(move);
  }
  game.undo();
  return moves;
}

/** Equal moves are chosen between at random. */
export const heuristic = (name: string, version: number, weights: Weights): Agent => ({ name, version, choose: (position, random) => pick(bestMoves(position, weights), random) });
