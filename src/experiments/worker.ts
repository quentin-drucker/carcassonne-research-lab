import { parentPort, workerData } from "node:worker_threads";
import { playDeck } from "./schedule.ts";

// Plays blocks of decks for run.ts and answers with one line of JSON per game.
parentPort!.on("message", ({ first, count }: { first: number; count: number }) => {
  let lines = "";
  for (let deck = first; deck < first + count; deck++) for (const result of playDeck(workerData, deck)) lines += `${JSON.stringify(result)}\n`;
  parentPort!.postMessage(lines);
});
