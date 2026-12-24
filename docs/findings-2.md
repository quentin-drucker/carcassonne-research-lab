# Findings 2: players that think ahead, and tables of 3 to 5

Run on 2026-12-23, following [analysis plan 2](analysis-plan-2.md) for the simple players and [analysis plan 3](analysis-plan-3.md) for the ones that think ahead. Both plans were merged before their runs. All tables are filled in from the result files by `python analysis/table_results.py write`. The players are described in [agents.md](agents.md).

## In short

1. **Thinking ahead is worth more than any single idea.** `expert` wins 89% of its two-player games against `instinct`, which judges positions the same way but does not look ahead.
2. **Watching the opponent wins games, not points.** `loner` ignores the others. With two players it scores more points on average than any of the other five, and still wins only 15% of its games against `expert`.
3. **Both ideas count for less at bigger tables.** The lead over the players that ignore opponents or give meeples no value shrinks from 3 to 5 players.
4. **The best simple strategy depends on the number of players.** `balanced` wins most with 2 or 3 players and collapses with 5, where it wins 9% instead of an equal 20%.
5. **More thinking still helps.** `master` considers twice as many moves and futures as `expert` and wins 66% of their games.

## Two players

<!-- duels-size -->
250 decks and 7,500 games, plus 150 decks and 300 games for master.
<!-- /duels-size -->

<!-- duels-matrix -->
| Row's win share | expert | realist | spender | loner | instinct | balanced |
| --- | --- | --- | --- | --- | --- | --- |
| **expert** |  | 56.1% | 82.9% | 84.6% | 88.6% | 95.1% |
| **realist** | 43.9% |  | 79.5% | 79.2% | 83.0% | 92.0% |
| **spender** | 17.1% | 20.5% |  | 54.2% | 60.0% | 77.0% |
| **loner** | 15.4% | 20.8% | 45.8% |  | 49.5% | 74.0% |
| **instinct** | 11.4% | 17.0% | 40.0% | 50.5% |  | 73.9% |
| **balanced** | 4.9% | 8.0% | 23.0% | 26.0% | 26.1% |  |
<!-- /duels-matrix -->

The five planned tests against 50%, corrected together:

<!-- duels-tests -->
| Pairing | Win share | 95% interval | Corrected p |
| --- | --- | --- | --- |
| expert against instinct | 88.6% | 85.9 to 91.3 | < 0.001 |
| expert against loner | 84.6% | 81.5 to 87.7 | < 0.001 |
| expert against spender | 82.9% | 79.7 to 86.1 | < 0.001 |
| expert against realist | 56.1% | 51.8 to 60.4 | 0.005 |
| master against expert | 65.7% | 60.9 to 70.4 | < 0.001 |
<!-- /duels-tests -->

Better judgment alone already helps: `instinct` looks only one turn ahead, like `balanced`, the best player of [findings 1](findings-1.md), and wins 74% of their games. Looking ahead then adds much more.

`realist` counts only the points already on the board, yet loses to `expert` only narrowly. **Once a player looks six turns ahead, it hardly needs to guess what an unfinished city may bring**, because it sees many of them finished in the futures it imagines.

<!-- duels-points -->
| Player | Average points against the other five |
| --- | --- |
| expert | 112.4 |
| realist | 109.3 |
| spender | 93.6 |
| loner | 115.5 |
| instinct | 99.2 |
| balanced | 90.2 |
<!-- /duels-points -->

<details><summary>Other pairings, reported without tests</summary>

<!-- duels-others -->
| Other pairings | Win share | 95% interval |
| --- | --- | --- |
| expert against balanced | 95.1% | 93.2 to 97.0 |
| spender against loner | 54.2% | 49.9 to 58.5 |
| realist against loner | 79.2% | 75.8 to 82.6 |
| instinct against loner | 50.5% | 46.4 to 54.6 |
| loner against balanced | 74.0% | 70.2 to 77.8 |
| realist against spender | 79.5% | 76.2 to 82.8 |
| spender against instinct | 60.0% | 55.8 to 64.2 |
| spender against balanced | 77.0% | 73.4 to 80.6 |
| realist against instinct | 83.0% | 79.8 to 86.2 |
| realist against balanced | 92.0% | 89.6 to 94.4 |
| instinct against balanced | 73.9% | 70.3 to 77.5 |
<!-- /duels-others -->

</details>

## Players that think ahead, with 3 to 5 players

<!-- experts-size -->
3 players: 150 decks, 4,500 games. 4 players: 200 decks, 4,000 games. 5 players: 600 decks, 3,000 games.
<!-- /experts-size -->

<!-- experts-shares -->
| Player | 3 players, equal share 33.3% | 4 players, equal share 25.0% | 5 players, equal share 20.0% |
| --- | --- | --- | --- |
| **expert** | 59.9% (58.1 to 61.6) | 41.7% (40.0 to 43.3) | 32.3% (30.7 to 34.0) |
| **spender** | 37.9% (36.4 to 39.5) | 30.9% (29.2 to 32.6) | 27.6% (26.0 to 29.2) |
| **loner** | 31.1% (29.4 to 32.9) | 26.1% (24.7 to 27.5) | 22.2% (20.7 to 23.6) |
| **instinct** | 26.3% (24.5 to 28.0) | 19.4% (18.1 to 20.7) | 16.0% (14.8 to 17.2) |
| **balanced** | 11.5% (10.3 to 12.7) | 7.0% (6.0 to 7.9) | 1.9% (1.4 to 2.4) |
<!-- /experts-shares -->

The nine planned tests, corrected together:

<!-- experts-differences -->
| Win share | Players | Difference | 95% interval | Corrected p |
| --- | --- | --- | --- | --- |
| expert minus instinct | 3 | +33.6 points | 30.8 to 36.4 | < 0.001 |
| expert minus instinct | 4 | +22.3 points | 20.0 to 24.6 | < 0.001 |
| expert minus instinct | 5 | +16.3 points | 14.0 to 18.6 | < 0.001 |
| expert minus loner | 3 | +28.7 points | 25.9 to 31.5 | < 0.001 |
| expert minus loner | 4 | +15.6 points | 13.2 to 18.0 | < 0.001 |
| expert minus loner | 5 | +10.2 points | 7.6 to 12.8 | < 0.001 |
| expert minus spender | 3 | +22.0 points | 19.3 to 24.6 | < 0.001 |
| expert minus spender | 4 | +10.8 points | 8.0 to 13.6 | < 0.001 |
| expert minus spender | 5 | +4.7 points | 2.0 to 7.4 | < 0.001 |
<!-- /experts-differences -->

Shares shrink as tables grow, so a smaller difference in points alone does not show that an idea matters less. The ratio does, and it moves the same way. Each player's wins for every 100 wins of `expert`:

<!-- experts-ratio -->
| Wins per 100 of expert | 3 players | 4 players | 5 players |
| --- | --- | --- | --- |
| spender | 63 | 74 | 85 |
| loner | 52 | 63 | 69 |
| instinct | 44 | 46 | 50 |
| balanced | 19 | 17 | 6 |
<!-- /experts-ratio -->

Without looking ahead, `instinct` stays at half of `expert`'s wins or less at every size. Without watching opponents, or without a value for meeples, it catches up as the table grows. The ratios were not part of the plan, so they are a description, not a test.

<!-- experts-points -->
| Average points | 3 players | 4 players | 5 players |
| --- | --- | --- | --- |
| expert | 81.6 | 63.7 | 53.9 |
| spender | 74.5 | 60.5 | 52.8 |
| loner | 80.2 | 63.0 | 52.8 |
| instinct | 73.6 | 58.9 | 49.9 |
| balanced | 66.7 | 49.7 | 37.5 |
<!-- /experts-points -->

## Simple players, with 3 to 5 players

<!-- simple-size -->
3 players: 3,000 decks, 90,000 games. 4 players: 4,000 decks, 80,000 games. 5 players: 10,000 decks, 50,000 games.
<!-- /simple-size -->

<!-- simple-shares -->
| Player | 3 players, equal share 33.3% | 4 players, equal share 25.0% | 5 players, equal share 20.0% |
| --- | --- | --- | --- |
| **builder** | 39.8% (39.4 to 40.3, p < 0.001) | 36.2% (35.8 to 36.6, p < 0.001) | 33.5% (33.1 to 34.0, p < 0.001) |
| **blocker** | 38.6% (38.2 to 39.1, p < 0.001) | 34.7% (34.2 to 35.1, p < 0.001) | 31.0% (30.5 to 31.4, p < 0.001) |
| **greedy** | 25.8% (25.4 to 26.2, p < 0.001) | 25.5% (25.2 to 25.9, p 0.001) | 24.6% (24.2 to 25.0, p < 0.001) |
| **balanced** | 48.1% (47.6 to 48.6, p < 0.001) | 23.4% (23.1 to 23.8, p < 0.001) | 9.2% (9.0 to 9.5, p < 0.001) |
| **saver** | 14.3% (13.9 to 14.7, p < 0.001) | 5.2% (4.9 to 5.4, p < 0.001) | 1.7% (1.5 to 1.9, p < 0.001) |
<!-- /simple-shares -->

`balanced` values a free meeple at 5 points at the start of the game, falling to 0 at the end, however many people play. With 2 players each has about 35 turns, with 5 only about 14. The likely reason for its collapse is that saving meeples then costs points that never come back. Two things fit this: `saver`, which has the same habit, collapses too, and the newer players, whose value for a meeple follows the turns a player has left and so starts lower at bigger tables, do not collapse. It was not tested by itself.

Does blocking lose value with more players? Builder minus blocker, corrected together:

<!-- simple-differences -->
| Win share | Players | Difference | 95% interval | Corrected p |
| --- | --- | --- | --- | --- |
| builder minus blocker | 3 | +1.2 points | 0.5 to 1.9 | < 0.001 |
| builder minus blocker | 4 | +1.6 points | 0.9 to 2.2 | < 0.001 |
| builder minus blocker | 5 | +2.5 points | 1.8 to 3.3 | < 0.001 |
<!-- /simple-differences -->

Yes, slightly. With two players `blocker` beat `builder` in 54% of their games. At bigger tables `builder` is ahead, by 1 to 3 points.

<!-- simple-points -->
| Average points | 3 players | 4 players | 5 players |
| --- | --- | --- | --- |
| builder | 73.6 | 61.6 | 53.8 |
| blocker | 69.9 | 59.7 | 52.6 |
| greedy | 69.0 | 58.7 | 51.6 |
| balanced | 73.5 | 55.6 | 43.3 |
| saver | 64.4 | 47.4 | 36.3 |
<!-- /simple-points -->

## Predictions against results

| Prediction | Result |
|---|---|
| Balanced wins most at every table size | **Wrong.** Only with 3 players |
| Blocker falls behind builder with three or more players | Right, but narrowly |
| Saver stays close to greedy | **Wrong.** It falls far behind, more with every extra player |
| Expert beats every other player at every table size | Right |
| Thinking ahead is worth more than any single idea | Right. With two players the margin over ignoring opponents is small (4.0 points, 95% interval 0.1 to 7.9, compared after the results) |
| Master beats expert | Right |
| Ignoring opponents costs less with more players | Right, by the ratios above |
| Giving meeples no value costs less with more players | Right, by the ratios above |

## Checks

- 156 stored games, spread over all eight runs, were replayed. All gave the stored scores and final state, and the independent Python checker found no differences.
- A second program recounted every win share from the raw games, with the same results.

## Limits

- `loner`, `spender` and `realist` lack one idea but were not tuned again without it. A retuned version might make up for part of the loss.
- In the futures it imagines, a player assumes that everyone else judges positions as it does. Here that is nearly true, which may flatter it.
- Results at a table depend on who else sits there. These tables hold only these players.
- `master` met only `expert`, in 300 games.
- **How strong these players are against people has not been measured.** `master` easily beats the creator of this project in casual games. `expert` has not been tried, and nobody else has played either of them.
- The raw games are not in git. `npm run experiment -- experiments/ID.json` rebuilds them and compares the checksum.
