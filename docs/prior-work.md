# Notes on prior work

## Read

**Ameneyro, Galván and Kuri Morales (2020), [Playing Carcassonne with Monte Carlo Tree Search](https://arxiv.org/abs/2009.12974).** Method and main result sections read.

- Two players, with fields. Each tile order is played twice with seats swapped.
- Tree search beat Star2.5 in 89% of games moving first and 77% moving second, with 70 games each. Two versions of tree search were close to each other over 200 games.
- Moving first was an advantage in all their pairings against Star2.5.
- Score difference was the search reward.
- A tile that could not be placed went to the bottom of the stack. This happened in about 2.3% of games. We remove such tiles.
- Stated weakness: agents were tuned against a random player.

**[Evolving the MCTS Upper Confidence Bounds (2022)](https://arxiv.org/abs/2208.13589).** Setup and result sections read.

- Two players and 3,990 games in total, in matches of 15 or 25 games.
- With 400 simulations per move, rewarding score difference beat rewarding win or loss by 45–4 and 48–2.
- Star1 did best of three Star algorithms, but only over 25-game matches.
- The authors discuss how hard it is to compare algorithms fairly at equal effort.

A text search of both papers found nothing on calibrated win probabilities, three or more players, or luck versus skill.

## Not read

- **Heyden (2009)**, cited by the 2020 paper as the source of the Star2.5 agent. No copy found.
- **Jappert (2022), Basel bachelor thesis.** The university server did not respond on 2026-12-23. The [author's code](https://github.com/maxjappert/mcts_carcassonne) is public. Its README describes several search policies, random and heuristic simulations, and reproducible tile orders.

Two papers are not a full literature review. Repeat the search before claiming that any result is new.
