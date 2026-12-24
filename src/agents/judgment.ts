// A fuller judgment of a position than heuristic.ts: it also knows that meeples come back, that the last free one matters most, and that fields gain from cities still to be finished.
import type { Game } from "../engine/game.ts";
import RULES from "../../data/rulesets/base-v1.json" with { type: "json" };
import { TILES } from "../engine/tiles.ts";

export interface Judgment {
  /** Share of the points still open in unfinished features that counts, times the chance of finishing them. */
  promise: number;
  /** A gap in a city or road closes with chance left / (left + gap). Higher is more doubtful. */
  gap: number;
  /** The same for each empty place around a monastery. */
  place: number;
  /** Points the first free meeple is worth at the start of a two-player game. It follows the turns a player has left, so it falls to nothing at the last tile and is lower with more players. */
  meeple: number;
  /** Each further free meeple is worth this share of the one before. */
  further: number;
  /** Share of a meeple's worth that counts while it stands on a feature, times the chance of finishing it. */
  back: number;
  /** Share of the points that counts for unfinished cities on one's fields, times the chance of finishing them. */
  field: number;
  /** How much the strongest opponent's position counts against one's own. */
  rival: number;
}

/** Tiles that make up the turns one player has at the start of a two-player game. */
const TURNS = 71 / 2;
const { completed: DONE, unfinished: OPEN, fields: FIELDS } = RULES;
const BORDERS = TILES.map((t) => t.fields.map((f) => f.cities)), FIRST_FIELD = TILES.map((t) => t.cities.length + t.roads.length);

// Reused by every call, because a search asks millions of times.
const worth = new Float64Array(5), counted = new Int32Array(40), cities = new Int32Array(80);

/** What each seat's position is worth in points, in a list that the next call overwrites. */
export function worths(game: Game, left: number, w: Judgment): Float64Array {
  const { land, owner, scores, supply } = game, seats = scores.length, free = (w.meeple * left) / seats / TURNS;
  const closing = left / (left + w.gap), filling = left / (left + w.place);
  for (let seat = 0; seat < seats; seat++) {
    let value = scores[seat]!, each = free;
    for (let i = supply[seat]!; i > 0; i--) { value += each; each *= w.further; }
    worth[seat] = value;
  }
  let known = 0;
  for (let segment = 0, limit = land.segmentLimit; segment < limit; segment++) {
    if (owner[segment]! < 0) continue;
    const feature = land.feature(segment);
    let seen = false;
    for (let i = 0; i < known; i++) if (counted[i] === feature) { seen = true; break; }
    if (seen) continue;
    counted[known++] = feature;
    const kind = land.kind(segment);
    let points: number, chance = 0;
    if (kind === "field") points = FIELDS.pointsPerCompletedCity * land.completedCities(segment) + (w.field ? w.field * FIELDS.pointsPerCompletedCity * comingCities(game, segment, closing) : 0);
    else {
      const tiles = land.tileCount(segment);
      if (kind === "monastery") {
        chance = filling ** (9 - tiles);
        points = OPEN.monasteryBase + OPEN.monasteryPerNeighbor * (tiles - 1);
        points += w.promise * chance * (DONE.monastery - points);
      } else {
        chance = closing ** land.openEnds(segment);
        const now = kind === "road" ? OPEN.roadPerTile * tiles : OPEN.cityPerTile * tiles + OPEN.cityPerPennant * land.pennants(segment);
        const then = kind === "road" ? DONE.roadPerTile * tiles : DONE.cityPerTile * tiles + DONE.cityPerPennant * land.pennants(segment);
        points = now + w.promise * chance * (then - now);
      }
    }
    const claims = land.claims[feature]!;
    let most = 0;
    for (let seat = 0; seat < seats; seat++) most = Math.max(most, (claims >> (3 * seat)) & 7);
    for (let seat = 0; seat < seats; seat++) {
      const meeples = (claims >> (3 * seat)) & 7;
      if (!meeples) continue;
      if (meeples === most) worth[seat]! += points;
      worth[seat]! += w.back * chance * free * meeples;
    }
  }
  return worth;
}

/** Expected number of cities on this field that are still to be finished. */
function comingCities(game: Game, field: number, closing: number): number {
  const { land } = game;
  let known = 0, sum = 0;
  for (const s of land.members(field)) {
    const type = land.board.tile[land.cell(s)]!;
    for (const city of BORDERS[type]![(s & 7) - FIRST_FIELD[type]!]!) {
      const feature = land.feature((s & ~7) + city), open = land.openEnds(feature);
      if (!open || known === cities.length) continue;
      let seen = false;
      for (let i = 0; i < known; i++) if (cities[i] === feature) { seen = true; break; }
      if (seen) continue;
      cities[known++] = feature;
      sum += closing ** open;
    }
  }
  return sum;
}

/** One seat's advantage: its own worth, less what the strongest opponent's counts. */
export function judge(game: Game, seat: number, left: number, w: Judgment): number {
  const all = worths(game, left, w);
  let strongest = -Infinity;
  for (let i = 0; i < game.scores.length; i++) if (i !== seat) strongest = Math.max(strongest, all[i]!);
  return all[seat]! - w.rival * strongest;
}
