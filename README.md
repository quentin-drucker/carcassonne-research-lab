# Carcassonne Research Lab

What makes a strategy effective in the tile-laying game Carcassonne? This project looks for answers by simulating large numbers of games, and presents them on a site built around a 3D miniature board.

**First findings:** in 330,000 games between simple computer players, combining strategic ideas clearly beat using any one of them, and holding the opponent back was worth more than its points suggest. Read [the full report](docs/findings-1.md).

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
