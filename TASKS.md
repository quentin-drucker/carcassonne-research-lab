# Carcassonne Research Lab: tasks

"Done" means verified, not just written. Step numbers refer to the [master plan](docs/MASTER_PLAN.md).

## Now

- [ ] Gate 2: Quentin reviews the diorama ([default](docs/images/diorama.jpg), [close](docs/images/diorama-close.jpg), [from above](docs/images/diorama-top.jpg), [all tiles](docs/images/all-tiles.jpg)), including four new models: keep, well, crops, grass tufts

## Next

- [ ] Phase 3: baseline agents and first experiments

## Later

- [ ] Phases 4 to 9
- [ ] Test the 3D view on a phone (Phase 4)
- [ ] With the agent framework (Phase 3): give each seat its own random stream, and pick uniformly without the 1 in 4 billion rounding bias
- [ ] Read Jappert (2022) when the server responds, and look again for Heyden (2009)

## Done

- 2026-12-23: 2.5 Diorama built from the kit. City borders, roads, gates and scenery are tested against the separate tile drawings on all 24 tiles
- 2026-12-23: 2.4 Model kit: 16 models in the style of column A. A full board of them takes about 14 ms per frame on integrated graphics
- 2026-12-23: 2.3 Baked contact shading chosen over live: half the frame time on integrated graphics, and nearly the same picture
- 2026-12-23: 2.2 Style guide approved. Fonts and Three.js added
- 2026-12-23: 2.1 Look A, the painted model, chosen from three rendered directions
- 2026-12-23: **Gate 1** passed. Codex reviewed the engine: six findings fixed, two carried to Phase 3. 10,000 games agree again, and the engine is locked
- 2026-12-23: 1.7 Speed: 1.17 million random turns per second on one core. The gate enforces 100,000
- 2026-12-23: 1.6 The independent Python checker agrees on every turn and final score of 10,000 random games
- 2026-12-23: 1.5 Final scoring and full games with 2 to 5 players. Eight reference games are locked
- 2026-12-23: 1.4 Meeples, majorities and mid-game scoring. The Python checker agrees on every turn of 1,000 random games
- 2026-12-23: 1.3 Connected features with exact undo, equal to a full recount and to the joined tile drawings
- 2026-12-23: 1.2 Placement and legal moves, equal to a brute-force search over 60 random games
- 2026-12-23: **Gate 0** passed. Ruleset, name and research questions confirmed
- 2026-12-23: 1.1 Tile catalog, checked against two sources and by drawing
- 2026-12-23: 0.1 to 0.4 Repository, gate, rules spec, formats and research notes
