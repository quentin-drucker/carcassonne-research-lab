// Rebuilds a game from what lies on the table. The order of the turns is unknown, and nothing here needs it.
import { cellOf } from "../engine/board.ts";
import { Game } from "../engine/game.ts";
import { type Rotation, START_TILE, TILES, segments, tileType } from "../engine/tiles.ts";

/** A game between two turns, as someone looking at the table sees it. Coordinates may start anywhere. */
export interface TablePosition {
  scores: number[];
  /** Seat that draws the next tile. */
  next: number;
  tiles: { tile: string; x: number; y: number; rotation: number }[];
  meeples: { x: number; y: number; segment: string; player: number }[];
}

export interface Rebuilt {
  game: Game;
  /** The seat in `game` of each player. They differ because the engine derives whose turn it is from the number of tiles. */
  seatOf: number[];
  /** Tiles still to be drawn, by type. */
  unseen: number[];
  /** The board may be turned in `game`: where a table square is, and how many quarters clockwise everything turned. */
  cellAt: (x: number, y: number) => number;
  turns: number;
}

/** Builds the position, or throws an error that says what cannot be right. */
export function rebuild({ scores, next, tiles, meeples }: TablePosition): Rebuilt {
  const players = scores.length, game = new Game(players), { land } = game;
  if (!scores.every((s) => Number.isInteger(s) && s >= 0)) throw new Error("every score must be a whole number, 0 or more");
  if (!(Number.isInteger(next) && next >= 0 && next < players)) throw new Error("the next player is not at the table");
  const unseen = TILES.map((t) => t.count);
  for (const t of tiles) if (--unseen[TILES.indexOf(tileType(t.tile))]! < 0) throw new Error(`there are more tiles of type ${t.tile} than the game has`);

  // The engine starts from an upright starting tile at 0,0. Any tile of that type can play its part, once the board is turned to match.
  const start = tiles.find((t) => t.tile === START_TILE);
  if (!start) throw new Error(`the board needs a starting tile (${START_TILE})`);
  const turns = (4 - start.rotation) & 3;
  const cellAt = (x: number, y: number): number => {
    let [a, b] = [x - start.x, y - start.y];
    for (let i = 0; i < turns; i++) [a, b] = [b, -a]; // A quarter turn clockwise, with y pointing north.
    return cellOf(a, b);
  };
  const turnOf = new Map([[cellOf(0, 0), 0]]);
  let waiting = tiles.filter((t) => t !== start);
  while (waiting.length) {
    const later = waiting.filter((t) => {
      const cell = cellAt(t.x, t.y), type = TILES.indexOf(tileType(t.tile)), rotation = (t.rotation + turns) & 3;
      if (turnOf.has(cell)) throw new Error(`two tiles lie at ${t.x},${t.y}`);
      if (!land.board.canPlace(type, cell, rotation as Rotation)) return true;
      turnOf.set(cell, land.cells.length);
      game.place(type, cell, rotation); game.finishTurn();
      return false;
    });
    if (later.length === waiting.length) throw new Error(`the tile at ${later[0]!.x},${later[0]!.y} does not fit its neighbors`);
    waiting = later;
  }

  const seatOf = scores.map((_, p) => (((p - next + game.turn) % players) + players) % players);
  for (const m of meeples) {
    const turn = turnOf.get(cellAt(m.x, m.y)), seat = seatOf[m.player];
    if (turn === undefined) throw new Error(`a meeple stands at ${m.x},${m.y}, where there is no tile`);
    if (seat === undefined) throw new Error("a meeple belongs to nobody at the table");
    const place = segments(TILES[land.board.tile[land.cells[turn]!]!]!).indexOf(m.segment), segment = turn * 8 + place;
    if (place < 0) throw new Error(`the tile at ${m.x},${m.y} has no place ${m.segment}`);
    if (game.owner[segment]! >= 0) throw new Error(`two meeples share one place at ${m.x},${m.y}`);
    if (land.isComplete(segment)) throw new Error(`the meeple at ${m.x},${m.y} stands on something finished. Score it and take it back first`);
    if (game.supply[seat]! === 0) throw new Error("a player has more meeples than the game has");
    game.supply[seat]!--;
    game.owner[segment] = seat;
    land.claims[land.feature(segment)]! += 1 << (3 * seat);
  }
  scores.forEach((s, p) => (game.scores[seatOf[p]!] = s));
  return { game, seatOf, unseen, cellAt, turns };
}
