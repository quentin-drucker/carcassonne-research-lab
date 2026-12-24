import { xOf, yOf } from "../engine/board.ts";
import type { Kind, Landscape } from "../engine/landscape.ts";

export interface FeatureState {
  kind: Kind;
  x: number;
  y: number;
  segment: string;
  tiles: number;
  pennants: number;
  complete: boolean;
  completedCities: number;
}

type Place = Pick<FeatureState, "x" | "y" | "segment">;
const byPlace = (a: Place, b: Place) => a.x - b.x || a.y - b.y || (a.segment < b.segment ? -1 : 1);

/** Every connected feature in the standard order of docs/formats.md. Meant for checks and records, not for search. */
export function featureStates(land: Landscape): FeatureState[] {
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
      };
    })
    .sort(byPlace);
}
