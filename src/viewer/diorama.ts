// The nine-tile reference board for Gate 2, the same tiles as in the approved picture.
import { TILES } from "../engine/tiles.ts";
import type { Meeple, PlacedTile } from "./layout.ts";

export const DIORAMA: { tiles: PlacedTile[]; meeples: Meeple[] } = {
  tiles: [
    { tile: "city-cap-road-straight", x: 0, y: 0, rotation: 0 },
    { tile: "city-corner-road", x: 1, y: 0, rotation: 1 },
    { tile: "city-three-pennant", x: 0, y: 1, rotation: 2 },
    { tile: "city-caps-adjacent", x: 1, y: 1, rotation: 2 },
    { tile: "road-curve", x: -1, y: 0, rotation: 2 },
    { tile: "monastery", x: 0, y: -1, rotation: 1 },
    { tile: "city-cap-road-junction", x: -1, y: 1, rotation: 1 },
    { tile: "road-straight", x: 1, y: -1, rotation: 0 },
    { tile: "city-cap", x: -1, y: -1, rotation: 2 },
  ],
  meeples: [
    { x: 0.6, z: -6.6, player: 0 },
    { x: 10, z: 8.6, player: 1 },
    { x: 1.9, z: 12.4, player: 0 },
    { x: -7.98, z: 7.44, player: 1, lying: true },
  ],
};

/** Every tile type side by side, to check the art. Not a legal board. */
export const ALL_TILES: { tiles: PlacedTile[]; meeples: Meeple[] } = {
  tiles: TILES.map((t, i) => ({ tile: t.id, x: (i % 6) * 1.15, y: -Math.floor(i / 6) * 1.15, rotation: 0 })),
  meeples: [],
};
