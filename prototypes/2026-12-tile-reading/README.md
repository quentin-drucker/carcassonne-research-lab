# Can a photo of a tile be recognized by comparing it with one reference photo?

**Yes, for loose tiles.** The 24 types were learned from one photo and tested on four others: 48 tiles, each in all four turns (2026-12-24).

| Condition | Type and turn right |
|---|---|
| As photographed | 192 of 192 |
| 12 pixels per tile | 192 of 192 |
| Corners off by 2% | 960 of 960 |
| Corners off by 4% | 948 of 960 |
| Uneven colored light (added by the computer) | 956 of 960 |
| Corners off by 4%, such light and 24 pixels per tile | 948 of 960 |

The method was adjusted while looking at these photos, and all five show the same tiles on the same table in similar light. Nothing here tests tiles that touch or carry meeples.

What it took: corners from the straight edges (real corners are rounded), a comparison that ignores brightness and allows a small shift, and a separate look at the spot where the shield would be.

The photos show the publisher's artwork, so they stay in `references/private/`, outside git.

# Can meeples be found on tiles, and their color told?

**Promising, but only simulated.** `read_meeples.py` pastes photographed meeples (five colors, lying and standing, seen from above) at random places and turns onto the 48 photographed tiles: 480 tiles with a meeple and 48 without (2026-12-24).

| Question | Right |
|---|---|
| Which tile is it, under a meeple? | 480 of 480 |
| Where is the meeple? (within a fifth of a tile) | 471 of 480 |
| Which color? | 438 of 480. Lying 223 of 240, standing 215 of 240. Worst: standing green, 39 of 48, taken for blue |
| Is there a meeple at all? (difference of at least 0.4) | 474 of 480 found, 11 false alarms on 48 bare tiles |

The color rule was changed three times while looking at these results, so expect less on new photos. Learning the colors from one angle instead of two gave 414 of 480. Pasted meeples have no shadow, do not lean and share no light with the tile. Lying or standing was not tested.

Ideas for the real thing: ask which colors are playing, compare with the bare table color to correct the light, and let the player confirm every meeple.
