// Plays random games and has the independent Python checker replay them.
//   node scripts/random-games.ts [games=10000] [first seed=0]
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { placementCell, placementRotation, xOf, yOf } from "../src/engine/board.ts";
import { Game, NO_MEEPLE } from "../src/engine/game.ts";
import { seededRandom, shuffled } from "../src/engine/random.ts";
import { START_TILE, TILES } from "../src/engine/tiles.ts";
import { stateHash } from "../src/formats/canonical.ts";
import type { GameRecord, Turn } from "../src/formats/record.ts";
import { turnState } from "../src/formats/state.ts";

const DECK = TILES.flatMap((t, i) => Array<number>(t.count - (t.id === START_TILE ? 1 : 0)).fill(i));

// One stream drives the shuffle and every seat, which is fine for checking rules. Real agents get a stream each.
/** A complete random game with 2 to 5 players. `each` runs after every turn and after final scoring. `blocked` names a tile that is drawn last, while everyone plays to leave it nowhere to go. */
export function randomGame(seed: number, each: (game: Game, deckLeft: number) => void = () => {}, blocked?: string): GameRecord {
  const random = seededRandom(seed, "random-game");
  const players = 2 + (seed % 4);
  const game = new Game(players);
  const deck = shuffled(DECK, random);
  const target = TILES.findIndex((t) => t.id === blocked);
  if (blocked) deck.push(...deck.splice(deck.indexOf(target), 1));
  /** Positions left for the blocked tile after a move. */
  const room = (tile: number, move: number) => {
    game.place(tile, placementCell(move), placementRotation(move));
    const count = game.land.board.placements(target, []);
    game.undo();
    return count;
  };
  const turns: Turn[] = [];
  let discarded: string[] = [];
  const moves: number[] = [];
  deck.forEach((tile, i) => {
    const count = game.land.board.placements(tile, moves);
    if (!count) return discarded.push(TILES[tile]!.id);
    let move = moves[Math.floor(random() * count)]!;
    if (blocked) move = moves.slice(0, count).map((m) => ({ m, room: room(tile, m) })).sort((a, b) => a.room - b.room)[0]!.m;
    const cell = placementCell(move);
    const player = game.player;
    game.place(tile, cell, placementRotation(move));
    const options = game.land.segmentsOf(game.land.cells.length - 1).filter((s) => game.canClaim(s));
    const claim = options.length && random() < 0.7 ? options[Math.floor(random() * options.length)]! : NO_MEEPLE;
    const meeple = claim === NO_MEEPLE ? null : game.land.segmentName(claim);
    game.finishTurn(claim);
    const deckLeft = deck.length - i - 1;
    turns.push({ player, discarded, tile: TILES[tile]!.id, x: xOf(cell), y: yOf(cell), rotation: placementRotation(move), meeple, stateHash: stateHash(turnState(game, deckLeft)) });
    discarded = [];
    each(game, deckLeft);
  });
  game.finishGame();
  const finalHash = stateHash(turnState(game, 0));
  const finalScores = [...game.scores];
  each(game, 0);
  return {
    format: "game-record/1", ruleset: "base-v1", seeds: { tiles: seed, agents: Array(players).fill(seed) }, agents: Array(players).fill({ name: "random", version: 1 }),
    deck: deck.map((t) => TILES[t]!.id), turns, endDiscards: discarded, finalScores, finalHash,
  };
}

/** Differences the checker reports, one per line. */
export async function checkerReport(games: GameRecord[]): Promise<string[]> {
  const folder = mkdtempSync(join(tmpdir(), "carcassonne-"));
  try {
    const file = join(folder, "games.jsonl");
    writeFileSync(file, games.map((g) => JSON.stringify(g)).join("\n"));
    const { code, output } = await run("python", ["oracle/check.py", file]);
    const lines = output.split(/\r?\n/).filter(Boolean);
    if (code !== 0 && !lines.length) lines.push(`the checker stopped with code ${code}`);
    return lines;
  } finally {
    rmSync(folder, { recursive: true });
  }
}

function run(command: string, args: string[]): Promise<{ code: number | null; output: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args);
    let output = "";
    child.stdout.on("data", (d) => (output += d));
    child.stderr.on("data", (d) => (output += d));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, output }));
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]!).href) {
  const [count = 10_000, first = 0] = process.argv.slice(2).map(Number);
  const BATCH = 200;
  if (count <= BATCH) {
    const games = Array.from({ length: count }, (_, i) => randomGame(first + i));
    const report = await checkerReport(games);
    report.forEach((l) => console.log(`DIFFERENCE from seed ${first}: ${l}`));
    process.exitCode = report.length ? 1 : 0;
  } else {
    const starts = Array.from({ length: Math.ceil(count / BATCH) }, (_, i) => i * BATCH);
    let failed = 0;
    const worker = async () => {
      for (let start = starts.shift(); start !== undefined; start = starts.shift()) {
        const { code, output } = await run(process.execPath, [import.meta.filename, String(Math.min(BATCH, count - start)), String(first + start)]);
        if (code !== 0) failed++;
        if (output) process.stdout.write(output);
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, Math.min(16, availableParallelism() - 4)) }, worker));
    console.log(`${count} games from seed ${first}: ${failed ? `${failed} batch(es) differ` : "the checker agrees on every turn and every final score"}`);
    process.exitCode = failed ? 1 : 0;
  }
}
