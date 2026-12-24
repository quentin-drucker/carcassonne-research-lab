import data from "../../data/tiles/base-v1.json" with { type: "json" };

export type Side = "N" | "E" | "S" | "W";
export type Rotation = 0 | 1 | 2 | 3;

export interface TileType {
  id: string;
  count: number;
  /** Terrain on the N, E, S and W sides: c = city, r = road, f = field. */
  edges: string;
  cities: { sides: Side[]; pennants: number }[];
  roads: { sides: Side[] }[];
  monastery: boolean;
  /** Ports are half-sides, numbered clockwise from the left half of N (0) to the upper half of W (7). */
  fields: { ports: number[]; cities: number[] }[];
}

export const SIDES: readonly Side[] = ["N", "E", "S", "W"];
export const TILES = data.tiles as TileType[];
export const START_TILE = data.startTile;

const byId = new Map(TILES.map((t) => [t.id, t]));

export function tileType(id: string): TileType {
  const tile = byId.get(id);
  if (!tile) throw new Error(`unknown tile type: ${id}`);
  return tile;
}

/** Edge string after turning the tile clockwise by `rotation` quarter turns. */
export function rotateEdges(edges: string, rotation: Rotation): string {
  return edges.slice(4 - rotation) + edges.slice(0, 4 - rotation);
}

/** Names of every place on a tile that can hold a meeple: c0, r1, f0, m. */
export function segments(tile: TileType): string[] {
  return [
    ...tile.cities.map((_, i) => `c${i}`),
    ...tile.roads.map((_, i) => `r${i}`),
    ...tile.fields.map((_, i) => `f${i}`),
    ...(tile.monastery ? ["m"] : []),
  ];
}
