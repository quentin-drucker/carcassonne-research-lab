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
