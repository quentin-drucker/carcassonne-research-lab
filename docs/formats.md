# Data formats

Schemas are in `schemas/`. They are language-neutral, so the TypeScript engine and the Python checker read the same files.

## Coordinates and names

- The starting tile is at (0, 0) with rotation 0. **x** grows to the east and **y** to the north.
- **Rotation** counts clockwise quarter turns. Side *s* (N, E, S, W = 0 to 3) moves to (*s* + rotation) mod 4.
- **Ports** are half-sides used by fields. They run clockwise from 0 (left half of N) to 7 (upper half of W). Port *p* moves to (*p* + 2 × rotation) mod 8.
- **Connections across a side:** city to city, road to road. Seen from the two tiles, port 2*s* meets port 2*t* + 1 and port 2*s* + 1 meets port 2*t*, where *t* is the opposite side.
- **Segments** are named by their place in the tile's catalog entry: `c0` city, `r0` road, `f0` field, `m` monastery.

## Game record

- `deck` holds the 71 tiles in draw order. No other program needs to copy our shuffle.
- `discarded` lists tiles removed under rule T5 before the tile that was placed. `endDiscards` lists those removed after the last placement.
- `stateHash` describes the state at the end of the turn, after scoring and returned meeples. `finalHash` describes the state after final scoring.
- `src/formats/record.ts` checks what a schema cannot, such as the deck order and the turn order.

## Turn state

One standard description of a position, used to compare implementations.

| Field | Meaning |
|---|---|
| `turn` | Completed turns. 0 is the starting position |
| `final` | True only after final scoring. All meeples are then back in supply |
| `deckLeft` | Tiles not yet drawn |
| `scores`, `supply` | One entry per seat |
| `tiles` | Sorted by x, then y |
| `meeples` | Sorted by x, then y |
| `features` | One entry per connected feature, located at its first segment by x, then y, then segment name. The list has the same order |

Inside `features`: `tiles` counts different tiles (for a monastery, itself plus its neighbors), `pennants` is used only by cities, `completedCities` only by fields, `complete` is always false for fields, and `meeples` counts each seat's meeples.

**Hash.** Write the state as JSON with sorted keys, no spaces and integers only, encode it as UTF-8, and take the SHA-256. TypeScript and Python were confirmed to give the same hash, and a test pins the value.

## Run manifest

- A run starts as `incomplete` and becomes `final` when its files are listed with checksums. A final run never changes.
- `purpose` separates `pilot`, `tuning`, `test` and `confirmation` runs, whose tile seeds must not overlap.
- An incomplete run may resume only if everything else in the manifest is identical, including the code commit. The runner enforces this from step 3.2.

## Locked files

`locks.json` holds checksums of finished files. An accidental edit fails the gate. To change one on purpose, explain it in `DECISIONS.md`, raise its version if results depend on it, and run `npm run lock -- <file>`.
