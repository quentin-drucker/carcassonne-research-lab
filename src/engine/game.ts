import RULES from "../../data/rulesets/base-v1.json" with { type: "json" };
import { cellOf } from "./board.ts";
import { AROUND, Landscape } from "./landscape.ts";
import { START_TILE, TILES } from "./tiles.ts";

const START = TILES.findIndex((t) => t.id === START_TILE);
export const NO_MEEPLE = -1;

/**
 * Turns, meeples and scoring during the game (rules M1 to M6 and G1 to G8).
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

  place(type: number, cell: number, rotation: number): void {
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

  /** Takes back the placement if the turn is unfinished, otherwise the end of the last turn. */
  undo(): void {
    if (this.placed) {
      this.land.undo();
      this.placed = false;
      return;
    }
    const last = this.history.pop();
    if (!last) throw new Error("nothing to undo");
    while (this.returned.length > last.returned) {
      const { segment, player } = this.returned.pop()!;
      this.supply[player]!--;
      this.stand(segment, player);
    }
    if (last.claimed !== NO_MEEPLE) this.lift(last.claimed);
    last.scores.forEach((score, i) => (this.scores[i] = score));
    this.placed = true;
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

  /** Rules G2 to G4, for a completed feature. */
  private completedPoints(segment: number): number {
    const { land } = this;
    const kind = land.kind(segment);
    if (kind === "monastery") return RULES.completed.monastery;
    if (kind === "road") return RULES.completed.roadPerTile * land.tileCount(segment);
    return RULES.completed.cityPerTile * land.tileCount(segment) + RULES.completed.cityPerPennant * land.pennants(segment);
  }

  /** Rules G5, G6 and G8. Does nothing if no meeple stands there, so a feature is never scored twice. */
  private score(segment: number): void {
    const { land } = this;
    if (land.claims[land.feature(segment)] === 0) return;
    const counts = this.scores.map((_, player) => land.meeples(segment, player));
    const most = Math.max(...counts);
    const points = this.completedPoints(segment);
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
