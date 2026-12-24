// Runs a computer player beside the page, so the board stays smooth while it thinks.
import { type Saved, Table } from "./table.ts";

self.onmessage = (e: MessageEvent<Saved>) => postMessage(new Table(e.data).think());
