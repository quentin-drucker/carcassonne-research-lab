# Tests

After changing game logic, also run `node scripts/random-games.ts` (10,000 games, about 2.5 minutes).

Run all tests with `npm test`, or every check with `npm run gate`.

| File | What it covers |
|---|---|
| `board.test.ts` | Fast placements against a brute-force search, exact undo, seeded randomness |
| `tiles.test.ts` | Tile totals from two sources, segments against edges, and fields against the drawing |
| `landscape.test.ts` | Features against a full recount and against the joined tile drawings, exact undo, examples X1 to X4 and X7 |
| `game.test.ts` | Meeples and scoring, examples X1 to X20 and X22, and exact undo |
| `checker.test.ts` | Complete random games, all meeples accounted for, agreement with the Python checker, example X21, and the locked reference games |
| `formats.test.ts` | Schemas accept valid files and reject broken ones. Pins the state hash shared with Python |
| `boundaries.test.ts` | Import rules catch violations |

Add a regression test with every bug fix.
