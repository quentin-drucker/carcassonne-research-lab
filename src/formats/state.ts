import { xOf, yOf } from "../engine/board.ts";
import type { Game } from "../engine/game.ts";
import type { Kind, Landscape } from "../engine/landscape.ts";
import { TILES } from "../engine/tiles.ts";

export interface FeatureState {
  kind: Kind;
  x: number;
  y: number;
  segment: string;
  tiles: number;
  pennants: number;
  complete: boolean;
  completedCities: number;
  /** Meeples of each seat. */
  meeples: number[];
}

type Place = Pick<FeatureState, "x" | "y" | "segment">;
const byPlace = (a: Place, b: Place) => a.x - b.x || a.y - b.y || (a.segment < b.segment ? -1 : 1);

/** Every connected feature in the standard order of docs/formats.md. Meant for checks and records, not for search. */
export function featureStates(land: Landscape, players = 0): FeatureState[] {
  const place = (s: number): Place => ({ x: xOf(land.cell(s)), y: yOf(land.cell(s)), segment: land.segmentName(s) });
  const all = land.cells.flatMap((_, turn) => land.segmentsOf(turn));
  return all
    .filter((s) => land.feature(s) === s)
    .map((s) => {
      const kind = land.kind(s);
      return {
        kind,
        ...land.members(s).map(place).sort(byPlace)[0]!,
        tiles: land.tileCount(s),
        pennants: land.pennants(s),
        complete: land.isComplete(s),
        completedCities: kind === "field" ? land.completedCities(s) : 0,
        meeples: Array.from({ length: players }, (_, player) => land.meeples(s, player)),
      };
    })
    .sort(byPlace);
}

/** The position after a finished turn or after final scoring, in the standard form of docs/formats.md. */
export function turnState(game: Game, deckLeft: number) {
  const { land, owner } = game;
  const all = land.cells.flatMap((_, turn) => land.segmentsOf(turn));
  return {
    format: "turn-state/1",
    turn: game.turn,
    final: game.final,
    deckLeft,
    scores: [...game.scores],
    supply: [...game.supply],
    tiles: land.cells.map((cell) => ({ x: xOf(cell), y: yOf(cell), tile: TILES[land.board.tile[cell]!]!.id, rotation: land.board.rotation[cell]! })).sort((a, b) => a.x - b.x || a.y - b.y),
    meeples: all
      .filter((s) => owner[s]! >= 0)
      .map((s) => ({ x: xOf(land.cell(s)), y: yOf(land.cell(s)), segment: land.segmentName(s), player: owner[s]! }))
      .sort(byPlace),
    features: featureStates(land, game.scores.length),
  };
}
