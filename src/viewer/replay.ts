// Rebuilds any position of a recorded game with the engine, so the board can never show something the rules do not allow.
import { cellOf } from "../engine/board.ts";
import { Game, NO_MEEPLE } from "../engine/game.ts";
import type { Kind } from "../engine/landscape.ts";
import { type Rotation, START_TILE, TILES } from "../engine/tiles.ts";
import type { Turn } from "../formats/record.ts";
import { type Meeple, type PlacedTile, meepleSpot } from "./layout.ts";

/** The part of a game record that the board needs. A live game has no more than this. */
export interface Played { agents: { name: string; version: number }[]; turns: Omit<Turn, "stateHash">[] }

/** The starting tile and then the tile of every turn. */
export const placedTiles = (record: Played): PlacedTile[] =>
  [{ tile: START_TILE, x: 0, y: 0, rotation: 0 }, ...record.turns.map(({ tile, x, y, rotation }) => ({ tile, x, y, rotation: rotation as Rotation }))];

/** The last step of a replay: one for every turn and one for final scoring. */
export const lastStep = (record: Played) => record.turns.length + 1;

/** The game after this many steps. It is always played from the start, so jumping and stepping cannot differ. */
export function gameAt(record: Played, step: number): Game {
  const game = new Game(record.agents.length), { land } = game;
  record.turns.slice(0, step).forEach(({ tile, x, y, rotation, meeple }, i) => {
    game.place(TILES.findIndex((t) => t.id === tile), cellOf(x, y), rotation);
    game.finishTurn(meeple === null ? NO_MEEPLE : land.segmentsOf(i + 1).find((s) => land.segmentName(s) === meeple));
  });
  if (step >= lastStep(record)) game.finishGame();
  return game;
}

export function meeplesOf(game: Game, tiles: readonly PlacedTile[]): Meeple[] {
  const { land, owner } = game;
  return land.cells.flatMap((_, i) => land.segmentsOf(i).filter((s) => owner[s]! >= 0).map((segment) => ({ ...meepleSpot(tiles[i]!, land.segmentName(segment), owner[segment]!), segment })));
}

export interface Feature { kind: Kind; tiles: number; pennants: number; complete: boolean; completedCities: number; meeples: number[]; parts: { tile: number; segment: string }[] }

/** Everything known about the feature that a segment belongs to. */
export function featureOf(game: Game, tile: number, segment: string): Feature {
  const { land } = game, s = land.segmentsOf(tile).find((q) => land.segmentName(q) === segment)!, kind = land.kind(s);
  return {
    kind, tiles: land.tileCount(s), pennants: land.pennants(s), complete: land.isComplete(s), completedCities: kind === "field" ? land.completedCities(s) : 0,
    meeples: game.scores.map((_, player) => land.meeples(s, player)),
    parts: land.cells.flatMap((_, i) => land.segmentsOf(i).filter((q) => land.feature(q) === land.feature(s)).map((q) => ({ tile: i, segment: land.segmentName(q) }))),
  };
}
