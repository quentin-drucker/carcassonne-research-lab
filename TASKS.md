# Carcassonne Research Lab: tasks

"Done" means verified, not just written. Step numbers refer to the [master plan](docs/MASTER_PLAN.md).

## Now

Nothing. Quentin ended active work on 2026-12-24. The site and repository stay public.

## If the project resumes

- [ ] Try the "Real game" page on a phone during a real game
- [ ] Luck and skill split for each turn, shown in the replays as a win-chance graph with turning points (steps 5.4, 7.1 and 7.4)
- [ ] Test the extra-turn explanation of the seat advantage with equal turns for every seat (Phase 8, R1)
- [ ] Phases 5 to 9
- [ ] Read Jappert (2022) when the server responds, and look again for Heyden (2009)

## Done

- 2026-12-24: The tip about the view button appears every time a game, replay or real game is opened, no longer only the first time
- 2026-12-24: "Real game" shows the best moves for the drawn tile: spot, turn and meeple. One button places the best one, it can be changed, and nothing counts until it is confirmed. With settings for how it thinks ([advice](docs/agents.md#advice-for-a-real-game)). Checked in a desktop browser and at an emulated 375 x 812
- 2026-12-24: Trailer of 38 seconds in the README and on the overview page, made from the real pages and boards by the scripts in `assets/trailer/`
- 2026-12-24: Every page, chart, replay and picture uses the colors of the real meeples: red, blue, yellow, black and green (D-016). Looked at in the browser on every page
- 2026-12-24: "Real game" page: copy a game from the table with a tile picker or a photo, correct anything, and see who is ahead. On two photos not used for tuning, 35 of 38 tiles and 19 of 20 meeples were right ([photo reading](docs/photo-reading.md)). Checked at an emulated 375 x 812
- 2026-12-24: Any position on the table can be judged by playing out possible futures. Win chances passed the test fixed in advance: [evaluation](docs/evaluation.md)
- 2026-12-24: The repository and the [site](https://quentin-drucker.github.io/carcassonne-research-lab/) are public. Quentin watched a replay and tried play mode on a phone
- 2026-12-23: The replay opens with the four-player game. Games open in the view from above, and a first-time tip explains the view button
- 2026-12-23: Steps 6.1 to 6.3, players that think ahead, and results and replays for 2 to 5 players: [findings 2](docs/findings-2.md). 156 games replayed identically and passed the independent checker
- 2026-12-23: Play against 1 to 4 computer players on the 3D board, with mouse, touch or buttons. The game is saved in the browser, and a finished one can be replayed. Played to the end against master; phone layout checked at an emulated 375 × 812
- 2026-12-23: 4.5 Site with overview, results and replay, 6.1 MB in all. Checked at desktop and phone sizes. Its numbers are tested against the findings report and the raw games
- 2026-12-23: 4.4 Replay: play, step, jump, speed. Every step is rebuilt from the start, and jumping draws the same picture as stepping
- 2026-12-23: 4.3 Camera, tile and feature selection by mouse, touch and keyboard. Quentin chose the table (honey oak, joined boards) and the room. A full board takes 15 ms per frame on the Intel chip, with large windows drawn a little softer
- 2026-12-23: 4.2 Full boards from recorded games. The engine rebuilds every position, and it matches all 71 recorded states
- 2026-12-23: 4.1 All 24 tiles traced in every rotation, with a tested meeple spot for every city, road, field and monastery
- 2026-12-23: **Gate 3** passed. Quentin approved the [first findings](docs/findings-1.md)
- 2026-12-23: 3.5 First results from 330,000 games: a tournament of six agents, and the seat advantage for 2 to 5 players
- 2026-12-23: 3.4 Statistics with one deck as one sample. On made-up data with known answers, 95% intervals contain the truth about 95% of the time. Counting games as samples would give 66%
- 2026-12-23: 3.3 Greedy, saver, builder, blocker and balanced. Each beats random, and 1,000 matched decks confirm that each behaves as named ([agents](docs/agents.md))
- 2026-12-23: 3.2 Parallel runner. A run that was killed and continued gives exactly the same file as one that was not. About 8,300 random games per second on 16 cores
- 2026-12-23: 3.1 Agent interface and random agent. Every seat has its own random stream, picks are exactly even, and each released version is locked to how it plays
- 2026-12-23: **Gate 2** passed. Quentin approved the diorama and the keep, well, crops and grass tufts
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
