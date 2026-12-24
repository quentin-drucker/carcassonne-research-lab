import type { Agent } from "../agents/agent.ts";
import { agentId } from "../agents/index.ts";
import { xOf, yOf } from "../engine/board.ts";
import { Game, NO_MEEPLE } from "../engine/game.ts";
import { seededRandom, shuffled } from "../engine/random.ts";
import { START_TILE, TILES } from "../engine/tiles.ts";
import { stateHash } from "../formats/canonical.ts";
import type { GameRecord, Turn } from "../formats/record.ts";
import { turnState } from "../formats/state.ts";

/** The 71 tiles to draw, by type, unshuffled. */
export const DECK: readonly number[] = TILES.flatMap((t, i) => Array<number>(t.count - (t.id === START_TILE ? 1 : 0)).fill(i));

/** Plays one complete game. The tile seed alone decides the deck, and each seat has its own random stream. */
export function playGame(agents: readonly Agent[], seeds: GameRecord["seeds"]): GameRecord {
  if (seeds.agents.length !== agents.length) throw new Error("one seed is needed per agent");
  const game = new Game(agents.length);
  const deck = shuffled(DECK, seededRandom(seeds.tiles, "tiles"));
  const streams = seeds.agents.map((seed, seat) => seededRandom(seed, `agent ${seat}`));
  const unseen = TILES.map((_, type) => DECK.filter((t) => t === type).length);
  const turns: Turn[] = [];
  let discarded: string[] = [];
  deck.forEach((tile, i) => {
    unseen[tile]!--;
    const id = TILES[tile]!.id;
    if (!game.land.board.hasPlacement(tile)) return discarded.push(id);
    const player = game.player, agent = agents[player]!;
    const before = [game.turn, game.land.cells.length, ...game.scores, ...game.supply].join();
    const { cell, rotation, claim } = agent.choose({ game, tile, unseen: [...unseen] }, streams[player]!);
    if (game.placed || game.final || [game.turn, game.land.cells.length, ...game.scores, ...game.supply].join() !== before) throw new Error(`${agentId(agent)} did not undo the moves it tried`);
    game.place(tile, cell, rotation);
    game.finishTurn(claim);
    const meeple = claim === NO_MEEPLE ? null : game.land.segmentName(claim);
    turns.push({ player, discarded, tile: id, x: xOf(cell), y: yOf(cell), rotation, meeple, stateHash: stateHash(turnState(game, deck.length - i - 1)) });
    discarded = [];
  });
  game.finishGame();
  return {
    format: "game-record/1", ruleset: "base-v1", seeds,
    agents: agents.map(({ name, version, config }) => ({ name, version, ...(config && { config }) })),
    deck: deck.map((t) => TILES[t]!.id), turns, endDiscards: discarded, finalScores: [...game.scores], finalHash: stateHash(turnState(game, 0)),
  };
}
