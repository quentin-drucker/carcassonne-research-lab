// The best turns for a real position, found by the same search as the master, with a style of play that can be changed.
import type { Judgment } from "../agents/judgment.ts";
import { type Search, think } from "../agents/lookahead.ts";
import { TUNED } from "../agents/thinkers.ts";
import { NO_MEEPLE } from "../engine/game.ts";
import { seededRandom } from "../engine/random.ts";
import { type Rotation, TILES, tileType } from "../engine/tiles.ts";
import { type TablePosition, rebuild } from "./position.ts";

/** How long to think. `master` weighs as many moves and futures as the master, `quick` as many as the expert. */
export const THINKING = {
  quick: { moves: 8, futures: 4, turns: 6 },
  master: { moves: 16, futures: 8, turns: 6 },
  deep: { moves: 24, futures: 24, turns: 6 },
} satisfies Record<string, Search>;

/** Each idea can be left out, count as tuned (1), or count more. */
export const LEVELS = { off: 0, normal: 1, more: 1.6 };
export type Level = keyof typeof LEVELS;
export interface Style { thinking: keyof typeof THINKING; /** Holding back the strongest opponent. */ rivals: Level; /** Keeping meeples free. */ meeples: Level; /** Points that unfinished features may still bring. */ promises: Level }
export const STRONGEST: Style = { thinking: "master", rivals: "normal", meeples: "normal", promises: "normal" };

export interface Advised {
  x: number; y: number; rotation: Rotation;
  /** The place that gets a meeple, or null. */
  segment: string | null;
  /** Points it is worth less than the best turn, on average over the same futures. */
  behind: number;
}
export interface Advice { turns: Advised[]; /** How many futures each of these was tried in. */ futures: number }

const judgment = ({ rivals, meeples, promises }: Style): Judgment => ({ ...TUNED, rival: TUNED.rival * LEVELS[rivals], meeple: TUNED.meeple * LEVELS[meeples], promise: TUNED.promise * LEVELS[promises], field: TUNED.field * LEVELS[promises] });

/** The best three turns for the next player with this tile, best first. The same question always gets the same answer. Empty if the tile fits nowhere. */
export function advise(position: TablePosition, tile: string, style: Style): Advice {
  const { game, unseen, cellAt, turns } = rebuild(position), type = TILES.indexOf(tileType(tile));
  if (--unseen[type]! < 0) throw new Error(`all tiles of type ${tile} are on the board`);
  if (!game.land.board.hasPlacement(type)) return { turns: [], futures: 0 };
  const best = think({ game, tile: type, unseen }, judgment(style), { ...THINKING[style.thinking], finalists: 3 }, seededRandom(1, "advice")).slice(0, 3);
  const squares = new Map(position.tiles.flatMap(({ x, y }) => [[x, y + 1], [x + 1, y], [x, y - 1], [x - 1, y]] as const).map(([x, y]) => [cellAt(x, y), { x, y }]));
  return {
    futures: best[0]!.futures,
    turns: best.map(({ move: { cell, rotation, claim }, value }) => {
      game.place(type, cell, rotation);
      const segment = claim === NO_MEEPLE ? null : game.land.segmentName(claim);
      game.undo();
      return { ...squares.get(cell)!, rotation: ((rotation - turns) & 3) as Rotation, segment, behind: best[0]!.value - value };
    }),
  };
}
