# Carcassonne Research Lab: tasks

"Done" means verified, not just written. Step numbers refer to the [master plan](docs/MASTER_PLAN.md).

## Now

- [ ] 2.2 Style guide: waiting for approval

## Next

- [ ] 2.3 Renderer test: baked against live shading, chosen by frame times and screenshots

## Later

- [ ] Phases 3 to 9
- [ ] With the agent framework (Phase 3): give each seat its own random stream, and pick uniformly without the 1 in 4 billion rounding bias
- [ ] Read Jappert (2022) when the server responds, and look again for Heyden (2009)

## Done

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
