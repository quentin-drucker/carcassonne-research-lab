# Findings 1: first tournament and seat advantage

Run on 2026-12-23, following [analysis plan 1](analysis-plan-1.md), which was merged before the runs. All tables are filled in from the result files by `python analysis/first_results.py write`. The agents are described in [agents.md](agents.md).

## In short

1. **Combining the ideas beats any single one.** `balanced` won 71% to 86% of its games against every other strategy.
2. **Alone, blocking the opponent and investing in large features are worth far more than saving meeples**, at the weights used here.
3. **Between two players with a strategy, the first seat wins about 54% to 55%.** Between random players no advantage was found.
4. **The turn count seems to matter more than going first.** With 2 to 4 players the seat with one turn fewer wins least, and with 5 the only seat with an extra turn wins most. This was noticed after the results, so it still needs its own test.

## Which strategies win?

<!-- tournament-size -->
5,000 decks, 150,000 games. 1.0% of the games were tied.
<!-- /tournament-size -->

<!-- matrix -->
| Row's win share | balanced | blocker | builder | saver | greedy | random |
| --- | --- | --- | --- | --- | --- | --- |
| **balanced** |  | 73.9% | 71.5% | 85.8% | 84.7% | 100.0% |
| **blocker** | 26.1% |  | 54.2% | 55.8% | 66.3% | 100.0% |
| **builder** | 28.5% | 45.8% |  | 63.9% | 63.5% | 100.0% |
| **saver** | 14.2% | 44.2% | 36.1% |  | 52.7% | 100.0% |
| **greedy** | 15.3% | 33.7% | 36.4% | 47.3% |  | 100.0% |
| **random** | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% |  |
<!-- /matrix -->

<!-- pairings -->
| Pairing | Win share | 95% interval | Corrected p |
| --- | --- | --- | --- |
| saver against random | 100.0% | 99.9 to 100.0 | < 0.001 |
| blocker against random | 100.0% | 99.9 to 100.0 | < 0.001 |
| balanced against random | 100.0% | 99.9 to 100.0 | < 0.001 |
| builder against random | 100.0% | 99.9 to 100.0 | < 0.001 |
| greedy against random | 100.0% | 99.9 to 100.0 | < 0.001 |
| balanced against saver | 85.8% | 85.1 to 86.5 | < 0.001 |
| balanced against greedy | 84.7% | 84.0 to 85.4 | < 0.001 |
| balanced against blocker | 73.9% | 73.0 to 74.7 | < 0.001 |
| balanced against builder | 71.5% | 70.6 to 72.4 | < 0.001 |
| blocker against greedy | 66.3% | 65.4 to 67.2 | < 0.001 |
| builder against saver | 63.9% | 62.9 to 64.8 | < 0.001 |
| builder against greedy | 63.5% | 62.6 to 64.5 | < 0.001 |
| blocker against saver | 55.8% | 54.8 to 56.8 | < 0.001 |
| blocker against builder | 54.2% | 53.2 to 55.2 | < 0.001 |
| saver against greedy | 52.7% | 51.7 to 53.7 | < 0.001 |
<!-- /pairings -->

Every difference is clear after correcting for 15 tests. Random play won or tied 5 of its 50,000 games, too few for a meaningful rating, so the plan's rule leaves it out:

<!-- ratings -->
| Agent | Rating | 95% interval |
| --- | --- | --- |
| balanced | +187 | +184 to +190 |
| blocker | +1 | -2 to +4 |
| builder | +0 | -3 to +3 |
| saver | -83 | -86 to -80 |
| greedy | -105 | -108 to -103 |
<!-- /ratings -->

<!-- fit -->
Largest difference between a pairing's real win share and the one its ratings predict: 6.0 points (saver against blocker).
<!-- /fit --> A single rating therefore does not describe these agents fully: who wins also depends on how two styles meet. Use the pairings for exact statements.

<!-- points -->
| Agent | Average points against the other four |
| --- | --- |
| balanced | 102.5 |
| blocker | 86.4 |
| builder | 94.0 |
| saver | 91.0 |
| greedy | 86.4 |
<!-- /points -->

`blocker` and `greedy` score the same number of points, yet `blocker` wins 66% of their games. **Points alone are a poor measure of a strategy**, because holding the opponent back wins games without adding to one's own score.

## Does moving first help?

<!-- seats-size -->
10,000 decks per row, 180,000 games in all.
<!-- /seats-size -->

<!-- seats -->
| Agent | Players | Equal share | First seat | 95% interval | Relative to equal | Other seats in order | Corrected p |
| --- | --- | --- | --- | --- | --- | --- | --- |
| random | 2 | 50.0% | 50.6% | 49.8 to 51.3 | 1.012 (0.998 to 1.025) | 49.4% | 0.102 |
| greedy | 2 | 50.0% | 55.1% | 54.3 to 55.9 | 1.102 (1.087 to 1.116) | 44.9% | < 0.001 |
| balanced | 2 | 50.0% | 53.7% | 52.9 to 54.5 | 1.073 (1.059 to 1.088) | 46.3% | < 0.001 |
| balanced | 3 | 33.3% | 35.9% | 35.2 to 36.5 | 1.076 (1.059 to 1.094) | 36.6%, 27.5% | < 0.001 |
| balanced | 4 | 25.0% | 26.3% | 25.8 to 26.8 | 1.052 (1.033 to 1.071) | 26.9%, 28.1%, 18.6% | < 0.001 |
| balanced | 5 | 20.0% | 28.6% | 28.1 to 29.1 | 1.430 (1.406 to 1.453) | 14.8%, 15.8%, 19.4%, 21.5% | < 0.001 |
<!-- /seats -->

<!-- lead -->
| Agent | Players | First seat's points minus the average of the others |
| --- | --- | --- |
| random | 2 | +0.11 |
| greedy | 2 | +3.10 |
| balanced | 2 | +2.30 |
| balanced | 3 | +0.96 |
| balanced | 4 | +0.80 |
| balanced | 5 | +2.45 |
<!-- /lead -->

<!-- skill -->
| First-seat win share | Difference | 95% interval | Corrected p |
| --- | --- | --- | --- |
| greedy minus random | +4.5 points | 3.5 to 5.5 | < 0.001 |
| balanced minus random | +3.1 points | 2.1 to 4.1 | < 0.001 |
| balanced minus greedy | -1.4 points | -2.4 to -0.4 | 0.003 |
<!-- /skill -->

## The extra turn (noticed after the results)

The 71 tiles rarely divide evenly, so some seats get one turn more. Without discarded tiles:

| Players | Turns by seat | What happened |
|---|---|---|
| 2 | 36, 35 | The second wins least |
| 3 | 24, 24, 23 | The last wins least |
| 4 | 18, 18, 18, 17 | The last wins least |
| 5 | 15, 14, 14, 14, 14 | The second and third. The first, with its extra turn, wins far more than any other |

With 3 players the first and second seats do about equally well, and with 4 players the first is no better than the second and third. That fits an advantage from the extra turn, not from starting. Among seats with the same number of turns, later seats even seem to do better. With 5 players that effect is large: the last seat wins 21.5% and the second 14.8%, both with 14 turns. The turn count is therefore not the whole explanation.

This was not in the plan. The real test is a separate experiment that gives every seat the same number of turns.

## Predictions against results

| Prediction | Result |
|---|---|
| Balanced beats all others, random loses to all | Right |
| Blocker beats builder and saver | Right, but narrowly: 54% and 56% |
| The first seat's advantage shrinks with more players | **Wrong.** It is largest with 5 players, where only that seat has an extra turn |
| The advantage grows with skill | **Only partly.** It is larger for greedy and balanced than for random, but smaller for balanced than for greedy |

## Checks

- 120 stored games, spread over five of the runs, were replayed. All gave the stored scores and final state, and the independent Python checker found no differences.
- A second program recounted the seat shares for 3 to 5 players and one pairing from the raw games, with the same results.

## Limits

- **These are simple agents.** They look one turn ahead, and their weights are untuned. "Saving meeples is worth little" holds for this weight, not for Carcassonne in general.
- Each idea was tested by adding it to `greedy`. Its value could differ when added to a stronger player.
- The strategies met only with two players. The tables of 3 to 5 hold only `balanced`.
- The runs share decks, so their results are not fully independent of each other.
- The raw games are not in git. `npm run experiment -- experiments/ID.json` rebuilds them and compares the checksum.
