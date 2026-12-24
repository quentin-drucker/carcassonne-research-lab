// A real game on a real table, followed by hand or from photos. Holds only what lies on the table, so anything can be corrected at any time.
import { type Rebuilt, type TablePosition, rebuild } from "../evaluation/position.ts";
import { NO_MEEPLE } from "../engine/game.ts";
import { type Rotation, START_TILE, TILES, segments, tileType } from "../engine/tiles.ts";
import type { MeepleColor } from "../vision/meeples.ts";
import { type PlacedTile, TILE, segmentAt } from "./layout.ts";

export interface Standing { x: number; y: number; segment: string; player: number }
export interface Real { players: MeepleColor[]; scores: number[]; next: number; tiles: PlacedTile[]; meeples: Standing[] }

export const newGame = (players: MeepleColor[]): Real => ({ players, scores: players.map(() => 0), next: 0, tiles: [{ tile: START_TILE, x: 0, y: 0, rotation: 0 }], meeples: [] });
export const tileAt = (game: Real, x: number, y: number) => game.tiles.find((t) => t.x === x && t.y === y);
const position = ({ scores, next, tiles, meeples }: Real): TablePosition => ({ scores, next, tiles, meeples });

/** North, east, south, west: the order of a tile's edges. */
const NEXT_TO = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
const edgesOf = (tile: string, r: number) => { const { edges } = tileType(tile); return edges.slice(4 - r) + edges.slice(0, 4 - r); };
const fits = (game: Real, t: PlacedTile) => NEXT_TO.every(([dx, dy], side) => {
  const near = tileAt(game, t.x + dx, t.y + dy);
  return !near || edgesOf(near.tile, near.rotation)[(side + 2) % 4] === edgesOf(t.tile, t.rotation)[side];
});

/** Turns in which a tile fits at a square. Turns that look the same are listed once. */
export function turnsAt(game: Real, tile: string, x: number, y: number): Rotation[] {
  const seen = new Set<string>();
  return ([0, 1, 2, 3] as Rotation[]).filter((rotation) => {
    const look = edgesOf(tile, rotation);
    return !seen.has(look) && seen.add(look) && fits(game, { tile, x, y, rotation });
  });
}

/** Free squares next to the board where a tile fits. */
export function placesFor(game: Real, tile: string): { x: number; y: number }[] {
  if (!game.tiles.length) return [{ x: 0, y: 0 }];
  const free = new Map(game.tiles.flatMap((t) => NEXT_TO.map(([dx, dy]) => [`${t.x + dx},${t.y + dy}`, { x: t.x + dx, y: t.y + dy }] as const)));
  return [...free.values()].filter(({ x, y }) => !tileAt(game, x, y) && turnsAt(game, tile, x, y).length);
}

/** Tiles of a type that are not on the board. Below zero if there are too many. */
export const left = (game: Real, tile: string) => tileType(tile).count - game.tiles.filter((t) => t.tile === tile).length;
export const tileName = (tile: string) => { const [first, ...rest] = tile.replace("-pennant", " with shield").split("-"); return [first![0]!.toUpperCase() + first!.slice(1), ...rest].join(" "); };
/** The same tile with or without a shield, if the game has both. */
export const shieldTwin = (tile: string) => TILES.find((t) => t.id === (tile.endsWith("-pennant") ? tile.slice(0, -8) : `${tile}-pennant`))?.id;

/** What cannot be right on this board, with the tile to look at, or null. */
export function problem(game: Real): { text: string; tile?: PlacedTile } | null {
  if (!game.tiles.length) return { text: "Add a tile to begin." };
  const wrong = game.tiles.find((t) => !fits(game, t));
  if (wrong) return { text: "The sides of these two tiles do not match.", tile: wrong };
  const extra = game.tiles.find((t) => left(game, t.tile) < 0);
  if (extra) return { text: `The game has only ${tileType(extra.tile).count} of this tile, and the board has ${tileType(extra.tile).count - left(game, extra.tile)}.`, tile: extra };
  if (!game.tiles.some((t) => t.tile === START_TILE)) return { text: "The starting tile is missing: a road straight across with a city on one side." };
  try { rebuild(position(game)); return null; } catch (e) {
    const at = /at (-?\d+),(-?\d+)/.exec((e as Error).message), tile = at ? tileAt(game, Number(at[1]), Number(at[2])) : undefined;
    const text = /finished/.test((e as Error).message) ? "This meeple stands on something finished. Take it back." : /share one place/.test((e as Error).message) ? "Two meeples stand on the same spot." : /more meeples/.test((e as Error).message) ? "A player has more than 7 meeples on the board." : /does not fit/.test((e as Error).message) ? "This tile is not connected to the rest of the board." : `${(e as Error).message}.`;
    return tile ? { text, tile } : { text };
  }
}

const placeOf = (r: Rebuilt, x: number, y: number, segment: string): number => {
  const { land } = r.game, turn = land.cells.indexOf(r.cellAt(x, y));
  return land.segmentsOf(turn).find((s) => land.segmentName(s) === segment)!;
};

/** Places on a tile that is not on the board yet where the next player may put a meeple. */
export function claimable(game: Real, t: PlacedTile): string[] {
  let r: Rebuilt;
  try { r = rebuild(position(game)); } catch { return segments(tileType(t.tile)); } // A board with a mistake cannot be judged, so offer everything.
  r.game.place(TILES.indexOf(tileType(t.tile)), r.cellAt(t.x, t.y), (t.rotation + r.turns) & 3);
  const { land } = r.game;
  return land.segmentsOf(land.cells.length - 1).filter((s) => r.game.canClaim(s)).map((s) => land.segmentName(s));
}

/** Plays a whole turn for the next player: tile, meeple, points and meeples that come back. Needs a board without mistakes. */
export function playTurn(game: Real, t: PlacedTile, segment: string | null): Real {
  const r = rebuild(position(game));
  r.game.place(TILES.indexOf(tileType(t.tile)), r.cellAt(t.x, t.y), (t.rotation + r.turns) & 3);
  r.game.finishTurn(segment === null ? NO_MEEPLE : placeOf(r, t.x, t.y, segment));
  const meeples = [...game.meeples, ...(segment === null ? [] : [{ x: t.x, y: t.y, segment, player: game.next }])];
  return {
    ...game, tiles: [...game.tiles, t], next: (game.next + 1) % game.players.length, scores: r.seatOf.map((s) => r.game.scores[s]!),
    meeples: meeples.filter((m) => r.game.owner[placeOf(r, m.x, m.y, m.segment)]! >= 0),
  };
}

/** Puts a tile on a square, in place of any that lies there. Meeples stay if the new tile has the same place for them. Scores nothing. */
export function putTile(game: Real, t: PlacedTile): Real {
  const at = game.tiles.findIndex((o) => o.x === t.x && o.y === t.y), places = segments(tileType(t.tile));
  return { ...game, tiles: at < 0 ? [...game.tiles, t] : game.tiles.with(at, t), meeples: game.meeples.filter((m) => m.x !== t.x || m.y !== t.y || places.includes(m.segment)) };
}
export const takeTile = (game: Real, x: number, y: number): Real => ({ ...game, tiles: game.tiles.filter((t) => t.x !== x || t.y !== y), meeples: game.meeples.filter((m) => m.x !== x || m.y !== y) });
/** Puts a meeple of a player on a place, or takes away what stands there. */
export const putMeeple = (game: Real, x: number, y: number, segment: string, player: number | null): Real => ({
  ...game, meeples: [...game.meeples.filter((m) => m.x !== x || m.y !== y || m.segment !== segment), ...(player === null ? [] : [{ x, y, segment, player }])],
});

/** What a photo shows. Squares count from anywhere, with y pointing north. A meeple's place is measured in squares. */
export interface Seen { tiles: PlacedTile[]; meeples: { x: number; y: number; color: MeepleColor }[] }

const quarter = (x: number, y: number, times: number): [number, number] => { for (let i = 0; i < times; i++) [x, y] = [y, -x]; return [x, y]; };

/** How a photo has to be turned and moved to lie on the board, if the two are clearly the same game. */
export function align(game: Real, seen: Seen): { turns: number; dx: number; dy: number } | null {
  const same = (a: string, b: string) => a.replace("-pennant", "") === b.replace("-pennant", "");
  let best = null as { turns: number; dx: number; dy: number } | null, most = 0;
  for (let turns = 0; turns < 4; turns++) {
    const votes = new Map<string, number>();
    for (const s of seen.tiles) for (const t of game.tiles) {
      if (!same(s.tile, t.tile) || edgesOf(s.tile, (s.rotation + turns) & 3) !== edgesOf(t.tile, t.rotation)) continue;
      const [x, y] = quarter(s.x, s.y, turns), key = `${t.x - x},${t.y - y}`, n = (votes.get(key) ?? 0) + 1;
      votes.set(key, n);
      if (n > most) { most = n; best = { turns, dx: t.x - x, dy: t.y - y }; }
    }
  }
  return most >= 3 && most >= 0.5 * Math.min(game.tiles.length, seen.tiles.length) ? best : null;
}

/** Brings a photo onto the board. For the same game it keeps the tiles you already have, so corrections last, and adds new ones. Otherwise the photo becomes the board. */
export function fromPhoto(game: Real, seen: Seen): { game: Real; added: PlacedTile[]; same: boolean; /** Meeples left out because they stand on something finished. */ finished: MeepleColor[]; at: (x: number, y: number) => { x: number; y: number } } {
  const way = align(game, seen), { turns, dx, dy } = way ?? { turns: 0, dx: 0, dy: 0 };
  const at = (x: number, y: number) => { const [a, b] = quarter(x, y, turns); return { x: a + dx, y: b + dy }; };
  const read = seen.tiles.map((t): PlacedTile => ({ tile: t.tile, ...at(t.x, t.y), rotation: ((t.rotation + turns) & 3) as Rotation }));
  const added = way ? read.filter((t) => !tileAt(game, t.x, t.y)) : read, tiles = way ? [...game.tiles, ...added] : read;
  let result: Real = { ...game, tiles, meeples: [] };
  let free = (_x: number, _y: number, _segment: string): boolean => true;
  try { const r = rebuild(position(result)); free = (x, y, s) => !r.game.land.isComplete(placeOf(r, x, y, s)); } catch { /* A misread tile. The meeples can still stand where they are. */ }
  const finished: MeepleColor[] = [];
  for (const m of seen.meeples) {
    const player = game.players.indexOf(m.color), { x, y } = at(m.x, m.y);
    if (player < 0) continue;
    // The closest place that can hold a meeple: a meeple covers more than the thing it stands on.
    let found: Standing | null = null, done = false;
    // Fields are everywhere, so a road or a monastery just beside the middle of the meeple is the better guess.
    for (const kinds of ["rmc", "rmcf"]) if (!done) for (let reach = 0; reach <= (kinds === "rmc" ? 1 : 3) && !found; reach += 0.5) for (let a = 0; a < 6.28 && !found; a += reach ? 0.5 : 7) {
      const u = x + (reach / TILE) * Math.cos(a), v = y + (reach / TILE) * Math.sin(a), t = tileAt(result, Math.round(u), Math.round(v));
      if (!t) continue;
      const segment = segmentAt(t, [u * TILE, -v * TILE]);
      if (kinds === "rmc" && kinds.includes(segment[0]!) && !free(t.x, t.y, segment)) done = true;
      else if (kinds.includes(segment[0]!) && free(t.x, t.y, segment) && !result.meeples.some((o) => o.x === t.x && o.y === t.y && o.segment === segment)) found = { x: t.x, y: t.y, segment, player };
    }
    if (found) result = { ...result, meeples: [...result.meeples, found] };
    else if (done) finished.push(m.color);
  }
  return { game: result, added, same: Boolean(way), finished, at };
}

/** Reads a stored game, or gives null. */
export function restoreReal(text: string | null): Real | null {
  try {
    const g = JSON.parse(text!) as Real, n = g.players.length;
    g.tiles.forEach((t) => tileType(t.tile));
    return n >= 2 && n <= 5 && g.scores.length === n && g.next < n && g.meeples.every((m) => m.player < n && segments(tileType(tileAt(g, m.x, m.y)!.tile)).includes(m.segment)) ? g : null;
  } catch { return null; }
}
