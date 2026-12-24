# Judging a position

`src/evaluation/` estimates each player's chance to win and final score from what lies on the table: tiles, meeples, scores and whose turn is next. It plays the rest of the game many times with the remaining tiles shuffled, everyone choosing like `instinct@1`, and counts who wins.

## Test, fixed on 2026-12-24 before the test games were played

**Question:** when it says 70%, does that player win about 70% of the time?

- **Games:** equal players, 2 and 4 at a table, once all `instinct@1` and once all `expert@1`. The expert is the harder case, because the futures are played by a weaker player.
- **Positions:** after 18, 36 and 54 turns of every game, 200 futures each.
- **Decks:** from 2,900,000, not used by any other run. Pilot runs use decks from 900,000.
- **Pass:** each player's chances are put in ten groups (0 to 10%, 10 to 20% and so on). The gap between the average forecast and the share really won, averaged over the groups by size, is at most **5 points** for each of the four kinds of table. With fewer than 100 games the result is only a pilot.
- **Also reported:** the average miss of the projected points, and the Brier score against always saying "equal chances".

## Result

400 games for each kind of table, from deck 2,900,000. **All four pass.** An interrupted run was repeated for the two expert tables only; it had printed nothing for them.

| Table | Average gap | Brier score | Always "equal chances" | Projected points miss by |
|---|---|---|---|---|
| 2 `instinct` | 2.1 points | 0.160 | 0.246 | 9.5 |
| 4 `instinct` | 1.0 | 0.142 | 0.178 | 6.3 |
| 2 `expert` | 1.7 | 0.180 | 0.247 | 10.2 |
| 4 `expert` | 2.9 | 0.155 | 0.172 | 6.1 |

A lower Brier score is better.

## Limits

- **High chances are too optimistic with four experts.** "Said 74%" won 62% (52 forecasts) and "said 84%" won 73% (35). Such forecasts are rare there, so the average hides it.
- **Early forecasts say little.** After 18 turns they are only slightly better than equal chances, most of all with four players (0.168 against 0.172 for experts).
- Three and five players were not tested.
- All players were equally strong computer players. Whether the chances hold between people is unknown, and a stronger player's chances are underrated.

Repeat a row with `node scripts/forecast-test.ts expert 4 2900000 400 200`.
