# Analysis plan 1: first tournament and seat advantage

Written on 2026-12-23, before any of the runs below. Only pilots had been run. Changes after the results are listed at the end, with reasons.

## Runs

All use `test` decks and code merged into `main`. Settings are in `experiments/`.

| Run | Who | Decks | Games |
|---|---|---|---|
| `tournament-1` | All six agents, two players, every pairing from both seats | 5,000 | 150,000 |
| `seats-random-2` | `random@2` against itself | 10,000 | 20,000 |
| `seats-greedy-2` | `greedy@1` against itself | 10,000 | 20,000 |
| `seats-balanced-2` | `balanced@1` against itself | 10,000 | 20,000 |
| `seats-balanced-3`, `-4`, `-5` | `balanced@1` at a table of 3, 4 and 5 | 10,000 | 30,000 to 50,000 |

**Sample size.** In the pilots, the win share per deck varied with a standard deviation of at most 0.34 per pairing and 0.37 per seat. That gives 95% margins of about 1 point per pairing and 0.7 points per seat.

## Main questions

1. **Which strategies beat which?** Win share of each pairing, ties split. 15 tests against 50%, Holm-corrected together.
2. **How strong is each strategy?** Bradley-Terry ratings on the Elo scale. `random@2` is left out if it takes almost no points, because its rating would then rest on a handful of games.
3. **Does moving first help?** Win share of the first seat against an equal share, in the six seat runs. 6 tests, Holm-corrected together.
4. **Does the advantage shrink with skill?** Difference in first-seat win share between random, greedy and balanced, on the same decks. 3 tests, Holm-corrected.
5. **Does it shrink with more players?** The first seat's win share divided by an equal share, for 2 to 5 players. Reported with intervals, without a test.

A result counts as found if its corrected p-value is below 0.05. The size of an effect and its interval matter more than the p-value.

## Predictions

- Balanced beats all others. Random loses to all.
- Blocker, which won 67% against greedy in the pilot, also beats builder and saver.
- The first seat has a small advantage with two players, and less with more players.
- The advantage grows with skill. An extra turn is worth more to a player who uses it well.

## Known limits

- One deck is one sample. Runs share decks, so results from different runs are not independent of each other.
- The agents' weights are untuned, and all agents look only one turn ahead. The results describe these agents, not Carcassonne played well.
- With two players and no discarded tile, the first seat gets 36 turns and the second 35. With 3, 4 and 5 players the 71 tiles also divide unevenly. Moving first and having an extra turn cannot be separated here.

## Changes after the results

- Added, and marked as exploratory: the comparison of seats by their number of turns.
- Intervals are rounded outward in the tables, so that 99.98% is not shown as 100%.
