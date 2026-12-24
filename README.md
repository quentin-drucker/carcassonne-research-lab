# Carcassonne Research Lab

What makes a strategy effective in the tile-laying game Carcassonne? This project looks for answers by simulating large numbers of games, and presents them on a site built around a 3D miniature board.

[![Trailer: the 3D board, a replay, a game against the computer, a real board read from a photo, and the results](docs/images/trailer.webp)](https://quentin-drucker.github.io/carcassonne-research-lab/trailer.mp4)

**[Open the site](https://quentin-drucker.github.io/carcassonne-research-lab/)** or [watch the trailer in full quality with sound](https://quentin-drucker.github.io/carcassonne-research-lab/trailer.mp4).

**Findings so far, from about 569,000 simulated games:** thinking six turns ahead is worth more than any single strategic idea, holding the opponent back wins games without adding points, and the best simple strategy depends on the number of players. Read the reports on [simple strategies](docs/findings-1.md) and on [thinking ahead and bigger tables](docs/findings-2.md).

**Status:** complete as it stands, with some questions left open: how much of a game is luck and how much is skill, when fields pay off, and where games turn. The [tasks](TASKS.md) and the [master plan](docs/MASTER_PLAN.md) list what could come next.

## What you can do

| | |
|---|---|
| [![A finished game on the 3D board](docs/images/readme-replay.jpg)](https://quentin-drucker.github.io/carcassonne-research-lab/replay/)<br>**[Watch games](https://quentin-drucker.github.io/carcassonne-research-lab/replay/)** with 2 to 5 players, turn by turn, from above or in 3D. | [![Placing a tile in a game against the computer](docs/images/readme-play.jpg)](https://quentin-drucker.github.io/carcassonne-research-lab/replay/?play)<br>**[Play](https://quentin-drucker.github.io/carcassonne-research-lab/replay/?play)** against the computer, from simple strategies to players that think ahead. |
| [![A photo of a real board turning into the 3D board](docs/images/readme-photo.jpg)](https://quentin-drucker.github.io/carcassonne-research-lab/follow/)<br>**[Follow a real game](https://quentin-drucker.github.io/carcassonne-research-lab/follow/)**: photograph your board, compare each tile with the photo, and see who is likely to win and what the best move is. | [![Table of how often each player beats the others](docs/images/readme-results.jpg)](https://quentin-drucker.github.io/carcassonne-research-lab/results/)<br>**[Read the results](https://quentin-drucker.github.io/carcassonne-research-lab/results/)**: which strategies win, by how much, and how sure that is. |

## Run the checks

Needs Node.js 24 or later and Python 3.12 or later.

```
npm install
npm run gate
```

`npm run view` opens the replay on your computer. `npm run site` builds the public site into `_site/`.

## Documents

- [Master plan](docs/MASTER_PLAN.md)
- [Rules specification](docs/rules-spec.md)
- [Research questions](docs/research-questions.md) and [prior work](docs/prior-work.md)
- [Data formats](docs/formats.md)

## Notice

This is an independent, unofficial research project. It is not affiliated with or endorsed by the game's designer or publishers. The artwork here is original, except for the photo of a real game that appears in the trailer and one picture above. The code is under the [MIT License](LICENSE).
