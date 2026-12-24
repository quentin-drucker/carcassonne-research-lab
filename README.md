# Carcassonne Research Lab

What makes a strategy effective in the tile-laying game Carcassonne? This project looks for answers by simulating large numbers of games, and presents them on a site built around a 3D miniature board.

**[Open the site](https://quentin-drucker.github.io/carcassonne-research-lab/)** to watch games, play against the computer and read the results.

**Findings so far, from about 569,000 simulated games:** thinking six turns ahead is worth more than any single strategic idea, holding the opponent back wins games without adding points, and the best simple strategy depends on the number of players. Read the reports on [simple strategies](docs/findings-1.md) and on [thinking ahead and bigger tables](docs/findings-2.md). You can also play against the computer players on the 3D board.

![A finished game on the 3D board](docs/images/board.jpg)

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

This is an independent, unofficial research project. It is not affiliated with or endorsed by the game's designer or publishers. All artwork here is original. The code is under the [MIT License](LICENSE).
