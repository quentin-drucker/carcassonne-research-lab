# Analysis plan 3: players that think ahead

Written on 2026-12-23, before any of the runs below. The players were tuned on `tuning` decks and tried out on `pilot` decks only. Changes after the results are listed at the end, with reasons.

## Runs

All use `test` decks that no earlier run used, and code merged into `main`.

| Run | Games | Decks | Total games |
|---|---|---|---|
| `tournament-2` | All 15 pairings of expert, loner, spender, realist, instinct and balanced, both seat orders | 250 | 7,500 |
| `experts-3` | All 10 groups of three of expert, loner, spender, instinct and balanced, every seat rotation | 150 | 4,500 |
| `experts-4` | All 5 groups of four of the same, every rotation | 200 | 4,000 |
| `experts-5` | All five together, every rotation | 600 | 3,000 |
| `master-2` | Master against expert, both seat orders | 150 | 300 |

Thinking takes about 1,000 times as long as a one-turn choice, so there are far fewer games than in plans 1 and 2. A win share from 250 decks has a margin of about 4 points. One deck is one sample.

## Main questions

1. **What is thinking ahead worth?** Expert against instinct, which has the same judgment without looking ahead. Two players.
2. **What is each idea worth to a player that thinks ahead?** Expert against loner (ignores opponents), spender (gives free meeples no value) and realist (counts only points already on the board). Two players.
3. **Does more thinking make a stronger player?** Master, which considers twice as many moves and futures, against expert. Two players.
4. **Does this hold with more players?** The win share of expert minus that of instinct, loner and spender, at 3, 4 and 5 players.

Questions 1 to 3 are 5 tests against 50%, question 4 is 9 tests against 0. Each family is Holm-corrected. Reported without tests: all other pairings, average points, and balanced at every table size.

A result counts as found if its corrected p-value is below 0.05. The size of an effect and its interval matter more than the p-value.

## Predictions

- Expert beats every other player at every table size.
- Thinking ahead is worth more than any single idea.
- Master beats expert (it won 69% on 80 pilot decks).
- Ignoring opponents costs less with more players, because holding back one opponent also helps the others.
- Giving meeples no value costs less with more players, because each player has fewer turns to run out of them.

## Known limits

- Loner, spender and realist lack one idea but were not tuned again without it. A retuned version might make up for part of the loss.
- In the futures it imagines, a player assumes that everyone else judges positions as it does.
- The strength against people is unknown.

## Changes after the results

None yet.
