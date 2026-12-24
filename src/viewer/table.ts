// A live game with a seat for a person. It deals the tiles, applies every move with the engine and can be saved and continued.
import type { Move, Position } from "../agents/agent.ts";
import { AGENTS } from "../agents/index.ts";
import { placementCell, placementRotation, xOf, yOf } from "../engine/board.ts";
import { Game, NO_MEEPLE } from "../engine/game.ts";
import { seededRandom, shuffled } from "../engine/random.ts";
import { type Rotation, START_TILE, TILES } from "../engine/tiles.ts";
import type { Meeple, PlacedTile } from "./layout.ts";
import { meepleSpot } from "./layout.ts";
import type { Played } from "./replay.ts";

export type Spot = Meeple & { segment: number };

/** Everything needed to rebuild a game. A seat without an agent is the person's. */
export interface Saved { seats: (string | null)[]; seed: number; moves: Move[] }

export class Table {
  readonly saved: Saved;
  readonly game: Game;
  readonly record: Played;
  /** The tile to place, by type, or null when the game is over. */
  tile: number | null = null;
  private readonly deck: number[];
  private drawn = 0;
  private discarded: string[] = [];

  constructor({ seats, seed, moves }: Saved) {
    this.saved = { seats, seed, moves: [] };
    this.game = new Game(seats.length);
    this.record = { agents: seats.map((name) => ({ name: name ?? "you", version: name ? agentCalled(name).version : 1 })), turns: [] };
    this.deck = shuffled(TILES.flatMap((t, i) => Array<number>(t.count - (t.id === START_TILE ? 1 : 0)).fill(i)), seededRandom(seed, "tiles"));
    this.draw();
    for (const move of moves) this.play(move);
  }

  /** The seat to move. */
  get seat(): number { return this.game.player; }
  get yours(): boolean { return this.tile !== null && this.saved.seats[this.seat] === null; }
  get tilesLeft(): number { return this.deck.length - this.drawn; }

  /** What the seat to move may know. */
  position(): Position {
    const left = this.deck.slice(this.drawn);
    return { game: this.game, tile: this.tile!, unseen: TILES.map((_, type) => left.filter((t) => t === type).length) };
  }

  /** Free places for the tile, with the turns that fit there. Turns that look the same are listed once. */
  places(): Map<number, Rotation[]> {
    const list: number[] = [], count = this.game.land.board.placements(this.tile!, list), places = new Map<number, Rotation[]>();
    for (const p of list.slice(0, count)) places.set(placementCell(p), [...(places.get(placementCell(p)) ?? []), placementRotation(p)]);
    return places;
  }

  /** Where the tile would lie, and every feature on it that could take a meeple. */
  trial(cell: number, rotation: Rotation): { tile: PlacedTile; spots: Spot[] } {
    const { game } = this, { land } = game, tile: PlacedTile = { tile: TILES[this.tile!]!.id, x: xOf(cell), y: yOf(cell), rotation };
    game.place(this.tile!, cell, rotation);
    const spots = land.segmentsOf(land.cells.length - 1).filter((s) => game.canClaim(s)).map((segment) => ({ ...meepleSpot(tile, land.segmentName(segment), game.player), segment }));
    game.undo();
    return { tile, spots };
  }

  play(move: Move): void {
    const { game, record } = this, player = game.player;
    if (this.tile === null) throw new Error("the game is over");
    game.place(this.tile, move.cell, move.rotation);
    try { game.finishTurn(move.claim); } catch (error) { game.undo(); throw error; }
    record.turns.push({ player, discarded: this.discarded, tile: TILES[this.tile]!.id, x: xOf(move.cell), y: yOf(move.cell), rotation: move.rotation, meeple: move.claim === NO_MEEPLE ? null : game.land.segmentName(move.claim) });
    this.saved.moves.push(move);
    this.draw();
  }

  /** The move of the computer player whose turn it is. Depends only on the saved game. */
  think(): Move {
    return agentCalled(this.saved.seats[this.seat]!).choose(this.position(), seededRandom(this.saved.seed, `live ${this.game.turn}`));
  }

  /** Draws the next tile that fits somewhere (rule T5). */
  private draw(): void {
    this.tile = null; this.discarded = [];
    while (this.drawn < this.deck.length) {
      const tile = this.deck[this.drawn++]!;
      if (this.game.land.board.hasPlacement(tile)) { this.tile = tile; return; }
      this.discarded.push(TILES[tile]!.id);
    }
  }
}

/** The newest version of an agent. */
export function agentCalled(name: string) {
  const found = AGENTS.filter((a) => a.name === name).sort((a, b) => b.version - a.version)[0];
  if (!found) throw new Error(`no agent is called ${name}`);
  return found;
}

/** Reads a stored game. Anything that is not a legal game of ours gives null. */
export function restore(text: string | null): Table | null {
  try { return text ? new Table(JSON.parse(text)) : null; } catch { return null; }
}
