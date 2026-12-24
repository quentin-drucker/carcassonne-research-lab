# Analysis plan 2: mixed tables of three to five players

Written on 2026-12-23, before any of the runs below. No pilot was run. Changes after the results are listed at the end, with reasons.

## Runs

All use `test` decks that no earlier run used, and code merged into `main`. The five strategies take part. `random@2` is left out, because it almost never wins.

| Run | Tables | Decks | Games |
|---|---|---|---|
| `tables-3` | All 10 groups of three, each group in every seat rotation | 3,000 | 90,000 |
| `tables-4` | All 5 groups of four, each in every rotation | 4,000 | 80,000 |
| `tables-5` | All five together, in every rotation | 10,000 | 50,000 |

One deck is one sample. No strategy appears twice at a table.

## Main questions

1. **Which strategies win at mixed tables?** Each strategy's share of wins over the tables it sits at, against an equal share of one third, one quarter and one fifth. Ties are split. 15 tests, Holm-corrected together.
2. **Does blocking lose value with more players (R9)?** Win share of builder minus blocker, at each table size. 3 tests against 0, Holm-corrected together. With two players, blocker won 54.2% against builder.

Reported without tests: average points, and each strategy's win share relative to an equal share, next to the two-player tournament. The two-player figures come from other decks and from pairings, so that comparison is only descriptive.

A result counts as found if its corrected p-value is below 0.05. The size of an effect and its interval matter more than the p-value.

## Predictions

- Balanced wins most at every table size.
- Blocker falls behind builder with three or more players, because holding back one opponent also helps the others.
- Saver stays close to greedy.

## Known limits

- The same as in [plan 1](analysis-plan-1.md): untuned weights, and players that look one turn ahead.
- Every strategy's result depends on who else sits at the table. These tables hold only these five.
- Blocker and balanced watch only their strongest opponent, whatever the number of players.

## Changes after the results

None yet.
