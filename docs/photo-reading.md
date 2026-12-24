# Reading a real board from a photo

The "Real game" page copies a game from the table, tile by tile or from a photo, and shows who is ahead ([how far to trust that](evaluation.md)). The photo is read on the device and never sent anywhere.

## How

`src/vision/` finds a first tile, then grows the grid outward from the clearest neighbor, also across gaps. Each square is compared with all 24 tiles in four turns. The comparison ignores the worst-fitting 30% of a tile, so a meeple on it costs little. The tiles found first then correct the colors of the photo, and the board is read again. Meeples are what differs from the expected tile and has the color of a player in the game.

`data/tiles/looks.json` holds 16 x 16 blurred color measurements per tile type, made by `prototypes/2026-12-tile-reading/learn.py`. The photos show the publisher's artwork, so they stay out of the repository. The one exception, at Quentin's request, is a board photo seen for a few seconds in the README trailer.

## Result (2026-12-24)

One staged board with ten meeples, at 16 and then 22 tiles, each photographed from two opposite sides.

| Photos | Tiles right | Meeples right | False meeples |
|---|---|---|---|
| The two used to set the rules | 38 of 38 | 20 of 20 | 0 |
| The two opposite views | 35 of 38 | 19 of 20 | 0 |

The opposite views were not used to set any rule, but they were measured several times along the way. The misses there: one tile read as another, two tiles not found, and one black meeple not seen.

## Limits

- **One board, one table, one light, one phone and one edition.** Other light and other printings are untested, so expect more mistakes. The page marks uncertain tiles, shows each beside its photo, and lets every tile, shield and meeple be corrected.
- A photo adds tiles to a game but never replaces one that is already there, so corrections survive. A tile misread earlier must be corrected by hand.
- Lying and standing meeples are not told apart. The place on the tile decides whether it is a farmer.
- Scores and whose turn it is cannot be read. They are entered by hand.
