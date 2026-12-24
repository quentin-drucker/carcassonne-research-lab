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
- An incomplete run may resume only if everything else in the manifest is identical, including the code commit. The runner enforces this.
- Tile seeds per purpose: pilot 0 to 999,999, tuning from 1,000,000, test from 2,000,000, confirmation from 3,000,000. The runner refuses anything else.
- Test and confirmation runs need code that is merged into `main`, so the saved commit never disappears.
- Each line of `results/raw/ID.jsonl` is one game: `deck` (its tile seed), `seats` (the entrant in each seat, by its place in `agents`), `scores` (by seat) and `finalHash`. All games on one deck share their luck, so together they are **one sample**.
- If the games are missing, run the experiment again. They are rebuilt and must match the checksum.

## Locked files

`locks.json` holds checksums of finished files. An accidental edit fails the gate. To change one on purpose, explain it in `DECISIONS.md`, raise its version if results depend on it, and run `npm run lock -- <file>`.

## Random streams and agent versions

- A game's tile seed alone decides its deck. Each seat has its own stream, made from its agent seed and its seat number, so no agent can affect the tiles or another agent's choices.
- An agent sees the board, its tile and how many tiles of each type are left. It never sees their order.
- A released agent version never changes how it plays. `fixtures/agents/` holds its locked checksum, and an improvement gets a new version. To release one, add it to `src/agents/index.ts`, save the checksum the failing test prints, and lock that file.
- `random@1` appears only in the locked reference games, which a test script played. The agent is `random@2`.
