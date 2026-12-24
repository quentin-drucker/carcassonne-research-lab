// A game against the computer in which it is your turn, with a tile that can be turned and then take a meeple in a city.
import { xOf, yOf } from "../../src/engine/board.ts";
import { seededRandom } from "../../src/engine/random.ts";
import { TILES, segments } from "../../src/engine/tiles.ts";
import { type Saved, Table, agentCalled } from "../../src/viewer/table.ts";

const SEATS: Saved["seats"] = [null, "instinct", "instinct", "instinct"];
export function liveGame(first = 1) {
  for (let seed = first; ; seed++) {
    const table = new Table({ seats: SEATS, seed, moves: [] });
    for (let turn = 0; turn < 40; turn++) {
      if (table.yours && turn >= 28) for (const [cell, turns] of table.places()) {
        const { spots } = table.trial(cell, turns[2] ?? turns[0]!), city = spots.findIndex((s) => segments(TILES[table.tile!]!)[s.segment & 7]![0] === "c");
        const all = [...table.places().keys(), ...table.game.land.cells], xs = all.map(xOf), ys = all.map(yOf);
        if (turns.length >= 3 && city >= 0 && Math.max(...xs) - Math.min(...xs) < 13 && Math.max(...ys) - Math.min(...ys) < 9 && table.game.supply[0]! > 2) return { saved: table.saved, cell: { x: xOf(cell), y: yOf(cell) }, city, bounds: { xs: [Math.min(...xs), Math.max(...xs)], ys: [Math.min(...ys), Math.max(...ys)] }, tile: table.tile };
      }
      table.play(table.yours ? agentCalled("instinct").choose(table.position(), seededRandom(seed, `you ${turn}`)) : table.think());
    }
  }
}
