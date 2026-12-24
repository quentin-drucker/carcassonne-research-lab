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

export type Seeds = GameRecord["seeds"];

/** Called after every turn, with the tiles discarded just before it. */
type Watcher = (game: Game, turn: { player: number; discarded: string[]; tile: number; cell: number; rotation: number; claim: number; deckLeft: number }) => void;

/** Plays one complete game. The tile seed alone decides the deck, and each seat has its own random stream. */
export function simulate(agents: readonly Agent[], seeds: Seeds, watch: Watcher = () => {}): { game: Game; deck: number[]; endDiscards: string[] } {
  if (seeds.agents.length !== agents.length) throw new Error("one seed is needed per agent");
  const game = new Game(agents.length);
  const deck = shuffled(DECK, seededRandom(seeds.tiles, "tiles"));
  const streams = seeds.agents.map((seed, seat) => seededRandom(seed, `agent ${seat}`));
  const unseen = TILES.map((_, type) => DECK.filter((t) => t === type).length);
  let discarded: string[] = [];
  deck.forEach((tile, i) => {
    unseen[tile]!--;
    if (!game.land.board.hasPlacement(tile)) return discarded.push(TILES[tile]!.id);
    const player = game.player, agent = agents[player]!;
    const before = [game.turn, game.land.cells.length, ...game.scores, ...game.supply].join();
    const { cell, rotation, claim } = agent.choose({ game, tile, unseen: [...unseen] }, streams[player]!);
    if (game.placed || game.final || [game.turn, game.land.cells.length, ...game.scores, ...game.supply].join() !== before) throw new Error(`${agentId(agent)} did not undo the moves it tried`);
    game.place(tile, cell, rotation);
    game.finishTurn(claim);
    watch(game, { player, discarded, tile, cell, rotation, claim, deckLeft: deck.length - i - 1 });
    discarded = [];
  });
  game.finishGame();
  return { game, deck, endDiscards: discarded };
}

/** One complete game with everything another program needs to replay and check it. */
export function playGame(agents: readonly Agent[], seeds: Seeds): GameRecord {
  const turns: Turn[] = [];
  const { game, deck, endDiscards } = simulate(agents, seeds, (now, { player, discarded, tile, cell, rotation, claim, deckLeft }) => {
    const meeple = claim === NO_MEEPLE ? null : now.land.segmentName(claim);
    turns.push({ player, discarded, tile: TILES[tile]!.id, x: xOf(cell), y: yOf(cell), rotation, meeple, stateHash: stateHash(turnState(now, deckLeft)) });
  });
  return {
    format: "game-record/1", ruleset: "base-v1", seeds,
    agents: agents.map(({ name, version, config }) => ({ name, version, ...(config && { config }) })),
    deck: deck.map((t) => TILES[t]!.id), turns, endDiscards, finalScores: [...game.scores], finalHash: stateHash(turnState(game, 0)),
  };
}
