# Judging a position

`src/evaluation/` estimates each player's chance to win and final score from what lies on the table: tiles, meeples, scores and whose turn is next. It plays the rest of the game many times with the remaining tiles shuffled, everyone choosing like `instinct@1`, and counts who wins.

## Test, fixed on 2026-12-24 before the test games were played

**Question:** when it says 70%, does that player win about 70% of the time?

- **Games:** equal players, 2 and 4 at a table, once all `instinct@1` and once all `expert@1`. The expert is the harder case, because the futures are played by a weaker player.
- **Positions:** after 18, 36 and 54 turns of every game, 200 futures each.
- **Decks:** from 2,900,000, not used by any other run. Pilot runs use decks from 900,000.
- **Pass:** each player's chances are put in ten groups (0 to 10%, 10 to 20% and so on). The gap between the average forecast and the share really won, averaged over the groups by size, is at most **5 points** for each of the four kinds of table. With fewer than 100 games the result is only a pilot.
- **Also reported:** the average miss of the projected points, and the Brier score against always saying "equal chances".
