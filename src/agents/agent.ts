import { placementCell, placementRotation } from "../engine/board.ts";
import { type Game, NO_MEEPLE } from "../engine/game.ts";
import type { Random } from "../engine/random.ts";

/** What a player may know when choosing. The order of the remaining tiles is not part of it. */
export interface Position {
  /** The game before the tile is placed. An agent may try moves on it, but must undo them all. */
  game: Game;
  /** The tile to place. It always has a legal position. */
  tile: number;
  /** How many tiles of each type are still to be drawn, without the current one. */
  unseen: readonly number[];
}

export interface Move {
  cell: number;
  rotation: number;
  /** Segment that receives a meeple, or NO_MEEPLE. */
  claim: number;
}

/** A released version never changes how it plays: an improvement gets a new version number. */
export interface Agent {
  name: string;
  version: number;
  config?: object;
  /** Must depend on nothing but its arguments, and take every random choice from `random`. */
  choose(position: Position, random: Random): Move;
}

/** Every legal turn: each placement without a meeple and with one on each free segment. */
export function legalMoves({ game, tile }: Position): Move[] {
  const moves: Move[] = [];
  const placements: number[] = [];
  const count = game.land.board.placements(tile, placements);
  for (const p of placements.slice(0, count)) {
    const [cell, rotation] = [placementCell(p), placementRotation(p)];
    game.place(tile, cell, rotation);
    moves.push({ cell, rotation, claim: NO_MEEPLE });
    for (const segment of game.land.segmentsOf(game.land.cells.length - 1)) if (game.canClaim(segment)) moves.push({ cell, rotation, claim: segment });
    game.undo();
  }
  return moves;
}

/** One item, each exactly equally likely. Draws again in the rare case that would favor the first items. */
export function pick<T>(items: readonly T[], random: Random): T {
  if (!items.length) throw new Error("nothing to pick from");
  const range = 2 ** 32;
  const fair = range - (range % items.length);
  let draw: number;
  do draw = random() * range; while (draw >= fair);
  return items[draw % items.length]!;
}
