# Tests

Run all tests with `npm test`, or every check with `npm run gate`.

| File | What it covers |
|---|---|
| `board.test.ts` | Fast placements against a brute-force search, exact undo, seeded randomness |
| `tiles.test.ts` | Tile totals from two sources, segments against edges, and fields against the drawing |
| `formats.test.ts` | Schemas accept valid files and reject broken ones. Pins the state hash shared with Python |
| `boundaries.test.ts` | Import rules catch violations |

Add a regression test with every bug fix.
