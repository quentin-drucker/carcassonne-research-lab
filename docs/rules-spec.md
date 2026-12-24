# Rules specification: `base-v1`

The engine and the independent checker are both written from this document. Tests refer to rules by ID.

**Source.** [Complete Annotated Rules 7.3](https://www.dover.nh.gov/Assets/government/city-operations/library/borrow/library-of-things/carcassonne-rules.pdf) (CAR), base game, pages 10 to 23. The wording and examples here are our own. Values are stored in `data/rulesets/base-v1.json`, and tiles in `data/tiles/base-v1.json`.

## Setup

| ID | Rule | CAR page |
|---|---|---|
| S1 | There are 72 tiles in 24 types. One `city-cap-road-straight` tile starts on the board. The other 71 are shuffled into the deck. | 10, 11, 23 |
| S2 | There are 2 to 5 players. Each has 7 meeples for the board. The physical eighth meeple only marks the score. | 10, 11 |
| S3 | Seat 0 moves first, then seats play in order. Experiments control who sits where. | 11 |
| S4 | Everyone knows which tile types remain, but not their order. | our reading |

## Placing a tile

| ID | Rule | CAR page |
|---|---|---|
| T1 | The player draws the next tile and must place it if any legal position exists. | 11, 12 |
| T2 | The position must be empty and share a full side with at least one placed tile. Touching at a corner is not enough. | 11 |
| T3 | Every touching side must match: city to city, road to road, field to field. | 12 |
| T4 | The tile may be rotated in quarter turns. | 11 |
| T5 | A tile with no legal position in any rotation is removed from the game, and the same player draws again. | 12 |

## Placing a meeple

| ID | Rule | CAR page |
|---|---|---|
| M1 | After placing a tile, the player may place one meeple from their supply on that tile only. | 12 |
| M2 | It goes on one city, road, field or monastery segment of the tile. | 12 |
| M3 | The whole connected feature must hold no meeple, including the player's own. Connections made by the new tile count. | 13 |
| M4 | Separately claimed features may later be joined. All their meeples then share the feature. | 15, 17 |
| M5 | A feature completed by this tile may still be claimed, if M3 allows it. It is then scored at once. | 13, 16 |
| M6 | Meeples returned by scoring are available from the player's next turn, not in the same turn. | 13, 16 |

## Features

| ID | Rule | CAR page |
|---|---|---|
| F1 | A road ends at a junction, a city or a monastery. It is complete when both ends are closed or when it forms a loop. | 14 |
| F2 | A city is complete when it has no open side. | 14 |
| F3 | A monastery is complete when all 8 surrounding positions hold tiles. | 16 |
| F4 | Fields are separated by roads, cities and the edge of the board. They are never complete during play. | 16, 17 |
| F5 | Roads, cities and fields connect only through tile sides. | 11 |

## Scoring during the game

| ID | Rule | CAR page |
|---|---|---|
| G1 | After the meeple step, every feature completed by the new tile is scored. | 11, 14 |
| G2 | Road: 1 point per tile. | 14 |
| G3 | City: 2 points per tile plus 2 per pennant. Two-tile cities are not an exception. | 15 |
| G4 | Monastery: 9 points. | 16 |
| G5 | The player with the most meeples on the feature gets all its points. Tied players each get all the points. | 15 |
| G6 | Extra meeples do not multiply points. A feature without meeples gives nobody points. | 12, 15 |
| G7 | A tile counts once per feature, even if several of its segments belong to that feature. | 14, 15 |
| G8 | All meeples on a scored feature return to their owners, including those of players who lost the majority. | 16 |

## End of the game

| ID | Rule | CAR page |
|---|---|---|
| E1 | The game ends after the turn in which the last tile is placed, or when the remaining tiles were all removed under T5. | 18, our reading |
| E2 | Unfinished road: 1 point per tile. | 18 |
| E3 | Unfinished city: 1 point per tile plus 1 per pennant. | 18 |
| E4 | Unfinished monastery: 1 point plus 1 per surrounding tile. | 18 |
| E5 | Field: 3 points for each different completed city that borders it. A shared corner point is not a border. | 19, 20 |
| E6 | A city that borders several fields counts for each of them. | 19 |
| E7 | G5, G6 and G7 also apply to final scoring. | 18, 19 |
| E8 | The highest score wins. Each of *k* tied winners receives 1/*k* of a win. | 20, credit is ours |

## Worked examples

| ID | Situation | Result | Rules |
|---|---|---|---|
| X1 | A road runs from a junction through two straight tiles to another junction. A has a meeple on it. | Complete, 4 tiles, A scores 4 | F1, G2 |
| X2 | Four curves form a closed loop with one of A's meeples. | A scores 4 | F1, G2 |
| X3 | A road leaves a junction, passes three curves and returns to another side of the same junction. | 4 tiles, because the junction tile counts once. 4 points | F1, G7 |
| X4 | Two `city-cap` tiles face each other. | Complete, 4 points | F2, G3 |
| X5 | A city of three tiles with one pennant is complete. | 3×2 + 2 = 8 | G3 |
| X6 | The city in X5 is unfinished at the end. | 3 + 1 = 4 | E3 |
| X7 | A `city-caps-adjacent` tile has both of its cities joined through other tiles, in a completed city of four tiles without pennants. | The tile counts once. 4×2 = 8 | G7 |
| X8 | A and B each have one meeple in a completed city worth 10. | A scores 10 and B scores 10. Both meeples return | G5, G8 |
| X9 | A has two meeples and B one in a completed city worth 10. | A scores 10, B scores 0. All three return | G5, G6, G8 |
| X10 | A's road and B's road are joined by a new tile, which leaves the road open. | One road with one meeple each. Nobody else may claim it | M3, M4 |
| X11 | A player with no meeples left completes an unclaimed city. | No points, and nothing can be claimed | M1, G6 |
| X12 | A player completes an unclaimed two-tile city and claims it in the same turn. | 4 points. The meeple returns but cannot be placed again this turn | M5, M6 |
| X13 | A player's last meeple is in a city that their new tile completes. The tile also has an unclaimed field. | They cannot claim the field, because the meeple returns only after the meeple step | M1, M6 |
| X14 | B places the eighth tile around A's monastery. | A scores 9 | F3, G4 |
| X15 | One tile completes a road, a city and a neighboring monastery. | All three are scored in the same turn, each by its own majority | G1 |
| X16 | At the end, a monastery has 5 surrounding tiles. | 1 + 5 = 6 | E4 |
| X17 | A's field borders two completed cities and one unfinished city. | 6 | E5 |
| X18 | A field borders the same completed city on three tiles. | 3, because the city counts once | E5 |
| X19 | A completed city lies between A's field and B's field. | 3 for A and 3 for B | E6 |
| X20 | A field has two of A's meeples and two of B's, and borders one completed city. | 3 for A and 3 for B | E7, G5 |
| X21 | The deck's last tile fits nowhere. | It is removed and final scoring begins | T5, E1 |
| X22 | Three of four players tie for the highest score. | Each receives 1/3 of a win | E8 |

## Choices for you to confirm at Gate 0

1. **Tiles without a legal position** are removed automatically. The rulebook asks all players to agree, which a simulation cannot do.
2. **Original tile set**, without the abbot, gardens or river. The 2014 edition has one pennant fewer.
3. **Shared wins** for tied scores. Publishers differ, and the original rules give no tie-break.
