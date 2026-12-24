# Carcassonne Research Lab

What makes a strategy effective in the tile-laying game Carcassonne? This project looks for answers by simulating large numbers of games, and will present them on a site built around a 3D miniature board.

**Status:** foundation. The rules, data formats and tile catalog exist. The game engine is next.

![All 24 tile types](docs/tile-sheet.svg)

## Run the checks

Needs Node.js 24 or later and Python 3.12 or later.

```
npm install
npm run gate
```

`npm run tile-sheet` redraws the image above from the tile data.

## Documents

- [Master plan](docs/MASTER_PLAN.md)
- [Rules specification](docs/rules-spec.md)
- [Research questions](docs/research-questions.md) and [prior work](docs/prior-work.md)
- [Data formats](docs/formats.md)

## Notice

This is an independent, unofficial research project. It is not affiliated with or endorsed by the game's designer or publishers. All artwork here is original. The code is under the [MIT License](LICENSE).
