# Tests

Run all tests with `npm test`, or every check with `npm run gate`.

| File | What it covers |
|---|---|
| `board.test.ts` | Fast placements against a brute-force search, exact undo, seeded randomness |
| `tiles.test.ts` | Tile totals from two sources, segments against edges, and fields against the drawing |
| `landscape.test.ts` | Features against a full recount and against the joined tile drawings, exact undo, examples X1 to X4 and X7 |
| `game.test.ts` | Meeples and scoring: examples X1 to X5 and X7 to X15, exact undo, and random games replayed by the Python checker |
| `formats.test.ts` | Schemas accept valid files and reject broken ones. Pins the state hash shared with Python |
| `boundaries.test.ts` | Import rules catch violations |

Add a regression test with every bug fix.
