import { isSeed } from "../engine/random.ts";
import { START_TILE, TILES, segments, tileType } from "../engine/tiles.ts";

const same = (a: string[], b: string[]) => a.length === b.length && a.every((item, i) => item === b[i]);

export interface Turn {
  player: number;
  /** Tiles drawn before this one that had no legal position. */
  discarded: string[];
  tile: string;
  x: number;
  y: number;
  rotation: number;
  meeple: string | null;
  stateHash: string;
}

export interface GameRecord {
  format: "game-record/1";
  ruleset: string;
  seeds: { tiles: number; agents: number[] };
  agents: { name: string; version: number; config?: object }[];
  deck: string[];
  turns: Turn[];
  endDiscards: string[];
  finalScores: number[];
  finalHash: string;
}

/**
 * Consistency problems that a JSON schema cannot express. Legal placement and scoring are not checked here:
 * they need the engine. Expects a record that already passed the schema.
 */
export function recordProblems(record: GameRecord): string[] {
  const problems: string[] = [];
  const players = record.agents.length;
  if (record.seeds.agents.length !== players) problems.push("one seed is needed per agent");
  if (![record.seeds.tiles, ...record.seeds.agents].every(isSeed)) problems.push("a seed is not a 32-bit whole number");
  if (record.finalScores.length !== players) problems.push("one final score is needed per agent");

  const expected = TILES.flatMap((t) => Array<string>(t.count - (t.id === START_TILE ? 1 : 0)).fill(t.id));
  if (!same(expected.sort(), [...record.deck].sort())) problems.push("deck is not the tile set minus the starting tile");

  const drawn = [...record.turns.flatMap((t) => [...t.discarded, t.tile]), ...record.endDiscards];
  if (!same(drawn, record.deck)) problems.push("tiles drawn do not follow the deck order");

  const used = new Set(["0,0"]);
  record.turns.forEach((turn, i) => {
    if (turn.player !== i % players) problems.push(`turn ${i + 1}: wrong player`);
    const cell = `${turn.x},${turn.y}`;
    if (used.has(cell)) problems.push(`turn ${i + 1}: position ${cell} is already used`);
    used.add(cell);
    if (turn.meeple && TILES.some((t) => t.id === turn.tile) && !segments(tileType(turn.tile)).includes(turn.meeple))
      problems.push(`turn ${i + 1}: ${turn.tile} has no segment ${turn.meeple}`);
  });
  return problems;
}
