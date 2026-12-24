// Full random games per second on one core: placement, meeples, scoring, final scoring and undoing the whole game.
//   node scripts/speed.ts [seconds=5]
// Fails below the minimum of the master plan (step 1.7).
import { placementCell, placementRotation } from "../src/engine/board.ts";
import { Game, NO_MEEPLE } from "../src/engine/game.ts";
import { seededRandom, shuffled } from "../src/engine/random.ts";
import { START_TILE, TILES } from "../src/engine/tiles.ts";

const MINIMUM = 100_000;
const DECK = TILES.flatMap((t, i) => Array<number>(t.count - (t.id === START_TILE ? 1 : 0)).fill(i));
const moves: number[] = [];

function playAndUndo(game: Game, seed: number): number {
  const random = seededRandom(seed, "speed");
  for (const tile of shuffled(DECK, random)) {
    const count = game.land.board.placements(tile, moves);
    if (!count) continue;
    const move = moves[Math.floor(random() * count)]!;
    game.place(tile, placementCell(move), placementRotation(move));
    const claims = game.land.segmentsOf(game.land.cells.length - 1).filter((s) => game.canClaim(s));
    game.finishTurn(claims.length && random() < 0.7 ? claims[Math.floor(random() * claims.length)]! : NO_MEEPLE);
  }
  const turns = game.turn;
  game.finishGame();
  game.undo();
  while (game.turn) {
    game.undo();
    game.undo();
  }
  return turns;
}

const seconds = Number(process.argv[2] ?? 5);
const game = new Game(2);
for (let seed = 0; seed < 500; seed++) playAndUndo(game, seed); // let the compiler warm up
const rates = Array.from({ length: 5 }, (_, part) => {
  const start = performance.now();
  let turns = 0;
  for (let seed = part * 1e6; performance.now() - start < seconds * 200; seed++) turns += playAndUndo(game, seed);
  return (turns / (performance.now() - start)) * 1000;
}).sort((a, b) => a - b);
console.log(`${Math.round(rates[2]!)} turns per second (median of 5, ${Math.round(rates[0]!)} to ${Math.round(rates[4]!)})`);
if (rates[2]! < MINIMUM) {
  console.error(`below the minimum of ${MINIMUM}`);
  process.exitCode = 1;
}
