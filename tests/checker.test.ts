import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkerReport, randomGame } from "../scripts/random-games.ts";
import { recordProblems } from "../src/formats/record.ts";

test("E1, S2, G8: random games finish and every meeple is accounted for", () => {
  for (let seed = 0; seed < 40; seed++) {
    let turns = 0;
    const record = randomGame(seed, (game) => {
      const onBoard = game.scores.map((_, player) => game.owner.filter((o) => o === player).length);
      game.supply.forEach((s, player) => assert.equal(s + onBoard[player]!, 7));
      if (game.final) assert.deepEqual(new Set(game.supply), new Set([7]));
      else turns++;
    });
    assert.equal(record.turns.length, turns);
    assert.deepEqual(recordProblems(record), []);
  }
});

test("the independent Python checker agrees on every turn and final score, and catches errors", async () => {
  const games = Array.from({ length: 40 }, (_, seed) => randomGame(seed));
  games[7]!.turns[30]!.stateHash = "0".repeat(64);
  games[9]!.finalScores[0]!++;
  assert.deepEqual((await checkerReport(games)).map((l) => l.split(":")[0]), ["Game 8, turn 31, STATE_HASH", `Game 10, turn ${games[9]!.turns.length + 1}, FINAL_SCORES`]);
});

test("X21, T5, E1: a last tile that fits nowhere is removed and the game is scored", async () => {
  const games = Array.from({ length: 10 }, (_, seed) => randomGame(seed, undefined, "city-full-pennant"));
  assert.ok(games.some((g) => g.endDiscards.length === 1 && g.turns.length < 71));
  assert.deepEqual(await checkerReport(games), []);
});

test("the locked reference games are reproduced exactly", () => {
  const games = readFileSync("fixtures/random-games.jsonl", "utf8").trim().split("\n").map((line) => JSON.parse(line));
  assert.equal(games.length, 8);
  games.forEach((game, seed) => assert.deepEqual(randomGame(seed), game));
});
