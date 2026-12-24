# Agents

All agents see the same things: the board, their tile, and how many tiles of each type are left. None of them looks further than the current turn.

| Agent | How it chooses |
|---|---|
| `random@2` | Every legal turn is equally likely |
| `greedy@1` | The most points it would have if the game ended now |
| `saver@1` | Greedy, plus a value for every free meeple: 5 points at the start of the game, falling evenly to 0 at the end |
| `builder@1` | Greedy, plus the extra points its unfinished cities and monasteries would bring, times a rough chance of finishing them |
| `blocker@1` | Greedy, minus the points of its strongest opponent |
| `balanced@1` | All three additions, applied to both sides |

`saver`, `builder` and `blocker` each change **one** thing about `greedy`, so a difference in results has one cause. Equal moves are chosen between at random.

## Do they behave as named?

Measured with `node scripts/agent-behavior.ts` on 1,000 pilot decks. Each agent played `greedy@1` on every deck from both seats, 2,000 games. The table shows the difference from `greedy@1` playing the same opponent on the same decks, with 95% intervals.

| Agent | Named behavior | Difference from greedy | Win share against greedy |
|---|---|---|---|
| `saver@1` | More free meeples | 2.80 ± 0.02 meeples more | 52.4% ± 2.1 |
| `builder@1` | Larger payoffs | 0.79 ± 0.11 points more per scoring turn | 64.9% ± 2.0 |
| `blocker@1` | Fewer points for the opponent | 13.3 ± 1.0 points fewer | 67.2% ± 2.1 |
| `balanced@1` | Stronger overall | | 84.2% ± 1.6 |

Against `random@2`, every strategy won at least 99.9% of its games.

## Limits

- The weights (5 points per meeple, 1 for promises, 1 for the opponent) and the chance of finishing a feature were chosen by judgment. They are not tuned. "Saving meeples barely helps" is therefore a statement about this weight, not about saving meeples.
- These are pilot results between two players. The tournament in step 3.5 is the first real result.
