// Rebuilds any position of a recorded game with the engine, so the board can never show something the rules do not allow.
import { cellOf } from "../engine/board.ts";
import { Game, NO_MEEPLE } from "../engine/game.ts";
import { type Rotation, START_TILE, TILES } from "../engine/tiles.ts";
import type { GameRecord } from "../formats/record.ts";
import { type Meeple, type PlacedTile, meepleSpot } from "./layout.ts";

export interface Position { game: Game; tiles: PlacedTile[]; meeples: Meeple[] }

/** The position after this many turns, before final scoring. */
export function positionAt(record: GameRecord, turns = record.turns.length): Position {
  const game = new Game(record.agents.length), { land } = game;
  const tiles: PlacedTile[] = [{ tile: START_TILE, x: 0, y: 0, rotation: 0 }];
  for (const { tile, x, y, rotation, meeple } of record.turns.slice(0, turns)) {
    game.place(TILES.findIndex((t) => t.id === tile), cellOf(x, y), rotation);
    game.finishTurn(meeple === null ? NO_MEEPLE : land.segmentsOf(tiles.length).find((s) => land.segmentName(s) === meeple));
    tiles.push({ tile, x, y, rotation: rotation as Rotation });
  }
  const meeples = tiles.flatMap((t, i) => [...land.segmentsOf(i)].filter((s) => game.owner[s]! >= 0).map((s) => meepleSpot(t, land.segmentName(s), game.owner[s]!)));
  return { game, tiles, meeples };
}
