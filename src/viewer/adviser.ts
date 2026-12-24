// Looks for the best turns beside the page, so the board stays smooth.
import { type Style, advise } from "../evaluation/advice.ts";
import type { TablePosition } from "../evaluation/position.ts";

self.onmessage = ({ data: { position, tile, style } }: MessageEvent<{ position: TablePosition; tile: string; style: Style }>) => postMessage(advise(position, tile, style));
