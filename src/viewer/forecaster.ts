// Plays many possible endings of a real game in the background and reports after every batch.
import { forecast, oneFuture } from "../evaluation/futures.ts";
import { type TablePosition, rebuild } from "../evaluation/position.ts";
import { seededRandom } from "../engine/random.ts";

const FUTURES = 300, BATCH = 20;

self.onmessage = (e: MessageEvent<TablePosition>) => {
  const position = rebuild(e.data), finals: number[][] = [];
  while (finals.length < FUTURES) {
    for (let i = 0; i < BATCH; i++) finals.push(oneFuture(position, seededRandom(1, `future ${finals.length}`)));
    postMessage({ ...forecast(position, finals), done: finals.length >= FUTURES });
  }
};
