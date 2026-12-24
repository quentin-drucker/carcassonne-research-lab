// Players that think ahead. They try their best-looking moves in many possible futures and keep the one that turns out best.
import { placementCell, placementRotation } from "../engine/board.ts";
import { type Game, NO_MEEPLE } from "../engine/game.ts";
import { type Random, seededRandom, shuffled } from "../engine/random.ts";
import type { Agent, Move, Position } from "./agent.ts";
import { type Judgment, judge } from "./judgment.ts";

export interface Search {
  /** Moves worth thinking about, chosen by their value right after the move. */
  moves: number;
  /** Futures for each of them in the first round. Every round drops the worse half and doubles the futures for the rest. */
  futures: number;
  /** Turns played in each future, by all players together. */
  turns: number;
  /** For advice: the best few stay in to the end, for at least four rounds, so their values come from the same futures and can be compared. */
  finalists?: number;
}

/** Calls `visit` with every legal turn and its value right after it. */
function eachMove({ game, tile }: Position, left: number, w: Judgment, visit: (cell: number, rotation: number, claim: number, value: number) => void): void {
  const seat = game.player, { land } = game, places: number[] = [], count = land.board.placements(tile, places);
  for (let i = 0; i < count; i++) {
    const cell = placementCell(places[i]!), rotation = placementRotation(places[i]!);
    game.place(tile, cell, rotation);
    const first = (land.cells.length - 1) * 8;
    for (let claim = first - 1; claim < first + 8; claim++) {
      const segment = claim < first ? NO_MEEPLE : claim;
      if (segment !== NO_MEEPLE && !game.canClaim(segment)) continue;
      game.finishTurn(segment);
      visit(cell, rotation, segment, judge(game, seat, left, w));
      game.undo();
    }
    game.undo();
  }
}

const total = (unseen: readonly number[]) => unseen.reduce((sum, n) => sum + n, 0);

/** Every legal turn with its value right after it, best first. Equal moves come in random order. */
export function rankedMoves(position: Position, w: Judgment, random: Random): { move: Move; value: number }[] {
  const ranked: { move: Move; value: number }[] = [];
  eachMove(position, total(position.unseen), w, (cell, rotation, claim, value) => ranked.push({ move: { cell, rotation, claim }, value }));
  return shuffled(ranked, random).sort((a, b) => b.value - a.value);
}

/** The turn that looks best right after it. Equal ones are chosen between at random. */
export function quickMove(position: Position, left: number, w: Judgment, random: Random): Move {
  let best = -Infinity, ties = 0, move: Move = { cell: 0, rotation: 0, claim: NO_MEEPLE };
  eachMove(position, left, w, (cell, rotation, claim, value) => {
    if (value < best - 1e-9) return;
    ties = value > best + 1e-9 ? 1 : ties + 1;
    if (value > best) best = value;
    if (ties === 1 || random() * ties < 1) move = { cell, rotation, claim };
  });
  return move;
}

/** Plays on with the given tiles, everyone choosing by the same weights, and returns the value for `seat`. Leaves the game as it was. */
function playOn(game: Game, seat: number, tiles: readonly number[], unseen: readonly number[], turns: number, w: Judgment, random: Random): number {
  let played = 0, drawn = 0;
  while (drawn < tiles.length && played < turns) {
    const tile = tiles[drawn++]!;
    if (!game.land.board.hasPlacement(tile)) continue;
    const { cell, rotation, claim } = quickMove({ game, tile, unseen }, tiles.length - drawn, w, random);
    game.place(tile, cell, rotation); game.finishTurn(claim);
    played++;
  }
  const value = judge(game, seat, tiles.length - drawn, w);
  while (played--) { game.undo(); game.undo(); }
  return value;
}

/** The candidates with their average value over the futures they were tried in. The best comes first. */
export function think(position: Position, w: Judgment, search: Search, random: Random): { move: Move; value: number; futures: number }[] {
  const { game, tile } = position, { unseen } = position, seat = game.player;
  const bag = unseen.flatMap((n, type) => Array<number>(n).fill(type));
  let field = rankedMoves(position, w, random).slice(0, search.moves).map(({ move, value }) => ({ move, value, sum: 0, futures: 0 }));
  if (field.length === 1 || !bag.length) return field;
  const out: typeof field = [], { finalists = 1 } = search;
  for (let futures = search.futures; field.length > 1; futures *= 2) {
    for (let i = 0; i < futures; i++) {
      // Every candidate meets the same tiles and the same chance decisions, so they differ only by the move.
      const tiles = shuffled(bag, random), seed = Math.floor(random() * 2 ** 32);
      for (const c of field) {
        game.place(tile, c.move.cell, c.move.rotation); game.finishTurn(c.move.claim);
        c.sum += playOn(game, seat, tiles, unseen, search.turns, w, seededRandom(seed, "future")); c.futures++;
        game.undo(); game.undo();
      }
    }
    for (const c of field) c.value = c.sum / c.futures;
    field.sort((a, b) => b.value - a.value);
    if (field.length <= finalists && futures >= 8 * search.futures) break;
    out.unshift(...field.splice(Math.max(finalists, Math.ceil(field.length / 2))));
  }
  return [...field, ...out];
}

/** Chooses by judgment alone, without trying futures. */
export const instinct = (name: string, version: number, w: Judgment): Agent => ({ name, version, config: { ...w }, choose: (position, random) => quickMove(position, total(position.unseen), w, random) });

export const lookahead = (name: string, version: number, w: Judgment, search: Search): Agent => ({ name, version, config: { ...w, ...search }, choose: (position, random) => think(position, w, search, random)[0]!.move });
