import RULES from "../../data/rulesets/base-v1.json" with { type: "json" };
import { cellOf } from "./board.ts";
import { AROUND, Landscape } from "./landscape.ts";
import { START_TILE, TILES } from "./tiles.ts";

const START = TILES.findIndex((t) => t.id === START_TILE);
export const NO_MEEPLE = -1;

/**
 * Turns, meeples and all scoring (rules M1 to M6, G1 to G8 and E2 to E7).
 * A turn is place() and then finishTurn(). Either half can be undone, so a search can try meeples on a placed tile.
 */
export class Game {
  readonly land = new Landscape();
  readonly scores: number[];
  readonly supply: number[];
  /** Seat whose meeple stands on each segment, or -1. */
  readonly owner = new Int8Array(this.land.claims.length).fill(-1);
  /** True between place() and finishTurn(). */
  placed = false;
  /** Meeples returned to supply, in order. */
  private readonly returned: { segment: number; player: number }[] = [];
  /** Set by finishGame(), with what undo() needs to take it back. */
  private ended: { returned: number; scores: number[] } | null = null;
  private readonly history: { claimed: number; returned: number; scores: number[] }[] = [];

  constructor(players: number) {
    if (!(players >= RULES.players.min && players <= RULES.players.max)) throw new Error(`unsupported number of players: ${players}`);
    this.scores = Array<number>(players).fill(0);
    this.supply = Array<number>(players).fill(RULES.meeplesPerPlayer);
    this.land.place(START, cellOf(0, 0), 0);
  }

  /** Completed turns. */
  get turn(): number {
    return this.history.length;
  }

  /** The seat to move. */
  get player(): number {
    return this.turn % this.scores.length;
  }

  /** True after final scoring. */
  get final(): boolean {
    return this.ended !== null;
  }

  place(type: number, cell: number, rotation: number): void {
    if (this.final) throw new Error("the game is over");
    if (this.placed) throw new Error("finish the turn before placing another tile");
    this.land.place(type, cell, rotation);
    this.placed = true;
  }

  /** Whether the player may claim this segment of the tile just placed (rules M1 to M3). */
  canClaim(segment: number): boolean {
    return this.placed && this.supply[this.player]! > 0 && segment >> 3 === this.land.cells.length - 1 && this.land.hasSegment(segment) && this.land.claims[this.land.feature(segment)] === 0;
  }

  /** Places a meeple, or none, and then scores every feature the tile completed. */
  finishTurn(claim = NO_MEEPLE): void {
    if (!this.placed) throw new Error("place a tile first");
    if (claim !== NO_MEEPLE && !this.canClaim(claim)) throw new Error(`illegal meeple on segment ${claim}`);
    const { land } = this;
    const player = this.player;
    this.history.push({ claimed: claim, returned: this.returned.length, scores: [...this.scores] });
    this.placed = false;
    if (claim !== NO_MEEPLE) {
      this.supply[player]!--;
      this.stand(claim, player);
    }
    const turn = land.cells.length - 1;
    for (const segment of land.segmentsOf(turn)) if (land.isComplete(segment)) this.score(segment);
    for (const step of AROUND) {
      const monastery = land.monasteryAt(land.cells[turn]! + step);
      if (monastery >= 0 && land.isComplete(monastery)) this.score(monastery);
    }
  }

  /** Scores every meeple still on the board. Call it when no tile is left (rule E1), or to value an unfinished game. */
  finishGame(): void {
    if (this.placed || this.final) throw new Error("the game can end only once, between turns");
    this.ended = { returned: this.returned.length, scores: [...this.scores] };
    for (let segment = 0; segment < this.land.segmentLimit; segment++) if (this.owner[segment]! >= 0) this.score(segment);
  }

  /** Takes back final scoring, or the placement if the turn is unfinished, or else the end of the last turn. */
  undo(): void {
    if (this.placed) {
      this.land.undo();
      this.placed = false;
      return;
    }
    if (this.ended) {
      this.restore(this.ended);
      this.ended = null;
      return;
    }
    const last = this.history.pop();
    if (!last) throw new Error("nothing to undo");
    this.restore(last);
    if (last.claimed !== NO_MEEPLE) this.lift(last.claimed);
    this.placed = true;
  }

  private restore(before: { returned: number; scores: number[] }): void {
    while (this.returned.length > before.returned) {
      const { segment, player } = this.returned.pop()!;
      this.supply[player]!--;
      this.stand(segment, player);
    }
    before.scores.forEach((score, i) => (this.scores[i] = score));
  }

  private stand(segment: number, player: number): void {
    this.owner[segment] = player;
    this.land.claims[this.land.feature(segment)]! += 1 << (3 * player);
  }

  private lift(segment: number): void {
    const player = this.owner[segment]!;
    this.owner[segment] = -1;
    this.land.claims[this.land.feature(segment)]! -= 1 << (3 * player);
    this.supply[player]!++;
  }

  /** Rules G2 to G4 for completed features, E2 to E5 for the rest. */
  private points(segment: number): number {
    const { land } = this;
    const kind = land.kind(segment);
    if (kind === "field") return RULES.fields.pointsPerCompletedCity * land.completedCities(segment);
    const complete = land.isComplete(segment);
    const tiles = land.tileCount(segment);
    if (kind === "monastery") return complete ? RULES.completed.monastery : RULES.unfinished.monasteryBase + RULES.unfinished.monasteryPerNeighbor * (tiles - 1);
    const values = complete ? RULES.completed : RULES.unfinished;
    return kind === "road" ? values.roadPerTile * tiles : values.cityPerTile * tiles + values.cityPerPennant * land.pennants(segment);
  }

  /** Rules G5, G6 and G8. Does nothing if no meeple stands there, so a feature is never scored twice. */
  private score(segment: number): void {
    const { land } = this;
    if (land.claims[land.feature(segment)] === 0) return;
    const counts = this.scores.map((_, player) => land.meeples(segment, player));
    const most = Math.max(...counts);
    const points = this.points(segment);
    counts.forEach((count, player) => {
      if (count === most) this.scores[player]! += points;
    });
    for (const s of land.members(segment)) {
      const player = this.owner[s]!;
      if (player < 0) continue;
      this.returned.push({ segment: s, player });
      this.lift(s);
    }
  }
}

/** Rule E8: each of k tied winners receives 1/k of a win. */
export function winShares(scores: number[]): number[] {
  const best = Math.max(...scores);
  const winners = scores.filter((s) => s === best).length;
  return scores.map((s) => (s === best ? 1 / winners : 0));
}
