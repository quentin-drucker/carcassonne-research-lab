# Agents

All agents see the same things: the board, their tile, and how many tiles of each type are left. Only the expert and the four players based on it (master, loner, spender and realist) look further than the current turn.

| Agent | How it chooses |
|---|---|
| `random@2` | Every legal turn is equally likely |
| `greedy@1` | The most points it would have if the game ended now |
| `saver@1` | Greedy, plus a value for every free meeple: 5 points at the start of the game, falling evenly to 0 at the end |
| `builder@1` | Greedy, plus the extra points its unfinished cities and monasteries would bring, times a rough chance of finishing them |
| `blocker@1` | Greedy, minus the points of its strongest opponent |
| `balanced@1` | All three additions, applied to both sides |
| `instinct@1` | A fuller judgment with settings tuned by self-play, still for the current turn only |
| `expert@1` | The same judgment, looking 6 turns ahead: its 8 best-looking moves, each tried in at least 4 possible futures |
| `master@1` | The expert with 16 moves and at least 8 futures |
| `loner@1` | The expert, but it ignores its opponents |
| `spender@1` | The expert, but it gives a free meeple no value |
| `realist@1` | The expert, but it counts only points already on the board, not what features may still bring |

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

## How the thinking players work

**Judgment** (`judgment.ts`) puts a value in points on any position. Beyond the simple strategies it knows that a meeple comes back when its feature is finished, that the last free meeple is worth most, that fields gain from cities still to be finished, and that a free meeple is worth less the fewer turns a player has left.

**Looking ahead** (`lookahead.ts`): the player deals the unseen tiles in a random order it makes up, plays the next 6 turns for everyone by judgment, and values the position it reaches. All its candidate moves meet the same futures. After each round it drops the worse half and doubles the futures for the rest. It never sees the real order of the tiles.

**Tuning.** The settings came from a search by self-play on tuning decks: 48 variants per round, 300 decks each, 9 rounds, two players. A second search with four players found much the same values. All settings are in `thinkers.ts`.

What the trials on pilot decks showed (win shares with 95% intervals; the real test follows [analysis plan 3](analysis-plan-3.md)):

| Trial | Decks | Win share |
|---|---|---|
| Tuned judgment against `balanced@1` | 48 | 67.7% ± 8.6 |
| Looking 1 turn ahead against not at all | 48 | 54.7% ± 9.3 |
| 3 turns against not at all | 48 | 82.8% ± 7.9 |
| 6 turns against not at all | 48 | 94.8% ± 4.4 |
| 10 turns against 6 | 40 | 54.4% ± 9.8 |
| 16 turns against 6 | 40 | 49.4% ± 10.6 |
| 12 turns against 6, table of four (equal share 25%) | 48 | 29.0% ± 5.3 |
| Twice the moves and futures against the expert | 80 | 69.4% ± 6.1 |

**A meeple's worth follows the turns you have left.** In [three- to five-player games](analysis-plan-2.md), `balanced@1` fell from the best to one of the worst. With 5 players everyone has about 14 turns, so meeples rarely run out and saving them costs points. With worth tied to turns left, one setting does well at every table size tried.

## Advice for a real game

The "Real game" page asks the same search for the best moves (`src/evaluation/advice.ts`). The best three candidates stay in to the end, so they are compared over the same futures. "Points weaker" is the average difference in position value after those futures, not a certain loss.

| Setting | What it changes |
|---|---|
| Thinking | Quick: 8 moves, 4 futures at first, like the expert. Master: 16 and 8. Deep: 24 and 24 |
| Opponents, meeples, unfinished features | The weight of that idea: 0, as tuned, or 1.6 times as much |

Deep is the default. Against `master@1`, on 80 pilot decks and 160 two-player games each, deep won 59.4% ± 6.8 and the master setting 47.2% ± 6.1. Deep takes about four times as long as the master setting. Tables of three or more were not tested. The other weights are for trying out styles. Only the tuned ones were chosen because they win. With the last tile, tests compare the advice with every legal move. Before that it is an estimate, and no proof that a move is the best.

## Limits

- The weights of the first six (5 points per meeple, 1 for promises, 1 for the opponent) and the chance of finishing a feature were chosen by judgment. They are not tuned. "Saving meeples barely helps" is therefore a statement about this weight, not about saving meeples.
- The numbers on this page come from pilot games between two players. The real results are in [findings 1](findings-1.md) and [findings 2](findings-2.md).
