# Carcassonne Research Lab: architecture

The target design is in section 4 of [docs/MASTER_PLAN.md](docs/MASTER_PLAN.md). This page describes only what exists.

| Path | Contents |
|---|---|
| `data/tiles/base-v1.json` | The 24 tile types: sides, cities, roads, fields and which cities each field borders |
| `data/rulesets/base-v1.json` | Scoring values and rule options |
| `fixtures/random-games.jsonl` | Eight locked reference games. The engine must reproduce them exactly |
| `schemas/` | JSON schemas for every stored format |
| `src/engine/tiles.ts` | Typed access to the tile catalog, rotation and segment names |
| `src/engine/board.ts` | Tiles on a fixed grid, open cells, legal placements and exact undo |
| `src/engine/landscape.ts` | The board plus connected roads, cities, fields and monasteries. Union-find with rollback, and a ring that lists each feature's segments |
| `src/engine/game.ts` | Turns, meeples, majorities, scoring during and after the game, and win shares. Exact undo of whole turns, half turns and final scoring |
| `src/engine/random.ts` | Seeded random streams that do not affect each other |
| `src/agents/` | Computer players. `agent.ts` defines what they see and return. `heuristic.ts` values a position by three weights, and `strategies.ts` sets them. `index.ts` lists every released version. `judgment.ts`, `lookahead.ts` and `thinkers.ts` are the players that think ahead. Described in [docs/agents.md](docs/agents.md) |
| `scripts/agent-behavior.ts` | Measures whether each strategy behaves as named, against greedy on the same decks |
| `src/evaluation/` | `position.ts` rebuilds a game from what lies on the table, `futures.ts` plays out possible endings and gives win chances and projected scores. How far to trust them: `docs/evaluation.md`, measured with `scripts/forecast-test.ts` |
| `src/experiments/play.ts` | Plays one game between agents from its seeds, with or without a full record |
| `src/experiments/schedule.ts` | Which games an experiment consists of: every group of agents on every deck, once per seat rotation |
| `src/experiments/run.ts`, `worker.ts` | Plays them on all cores. Continues interrupted runs and never changes finished ones |
| `analysis/stats.py` | Python statistics, standard library only: intervals, corrected tests and ratings, with one deck as one sample |
| `analysis/first_results.py`, `table_results.py` | Fill the tables of `docs/findings-1.md` and `docs/findings-2.md` from the finished runs |
| `experiments/` | One settings file per experiment. `npm run experiment -- experiments/ID.json` runs or continues it |
| `results/` | One manifest per run, with the checksum of its games. The games are in `results/raw/`, outside git, and can be rebuilt from the manifest |
| `fixtures/agents/` | One locked checksum per released agent version. If it plays differently, the gate fails |
| `src/formats/` | Record consistency checks, the standard turn state and its hash |
| `src/design/` | Every color, type size, gap, icon and player emblem. Shown in `docs/style-guide.html`, which `npm run style-guide` generates |
| `src/site/` | The reading pages: overview and results. `pages.ts` writes them as plain HTML from the two files in `data/site/`, which `analysis/first_results.py write` and `analysis/table_results.py write` make from the raw games. `scripts/site.ts` bundles them with the replay page into `_site/` |
| `src/viewer/` | The 3D board. `layout.ts` decides which model stands where, without a browser, so tests can check it. `ground.ts` paints the ground of each tile, `scene.ts` builds the scene once and shows it at any turn. `table.ts` is a live game with a seat for a person, and `thinker.ts` lets the computer think beside the page. `room.ts` adds the table and the room, which are decoration only. `camera.ts` moves the camera, and `main.ts` is the replay page. `replay.ts` rebuilds any position of a recorded game (`data/replays/`) with the engine. `npm run view` serves the page |
| `src/vision/` | Finds the tiles and meeples of a real board in a photo: `image.ts`, `board.ts`, `meeples.ts`. Compares with `data/tiles/looks.json`. Results and limits: `docs/photo-reading.md` |
| `src/viewer/follow.ts` | The page that follows a real game. `real.ts` is its state without a browser, `reader.ts` reads photos, `forecaster.ts` judges the position and `adviser.ts` finds the best moves (`src/evaluation/advice.ts`), all beside the page |
| `assets/kit.py` | Builds and paints the 3D models in Blender, from the colors in `src/design/`. `node assets/build.ts` writes them to `assets/models/` |
| `assets/preview/` | Photographs the models in a real browser and times a full board of them: `node assets/preview/shoot.ts` |
| `assets/trailer/` | Films the README trailer frame by frame in a real browser (`film-all.sh`), then cuts it with captions and sound (`edit.py`) and encodes it with Blender |
| `oracle/` | A second implementation of the rules in Python, written only from the rules spec. `python oracle/check.py FILE.jsonl` replays recorded games and reports every difference |
| `scripts/random-games.ts` | Plays complete random games and has the Python checker replay them, in parallel |
| `scripts/speed.ts` | Full random games per second on one core. Part of the gate, which fails below 100,000 turns per second |
| `scripts/gate.ts` | Runs every check: speed first and alone, the rest in parallel |
| `scripts/check-boundaries.ts` | Module import rules, and raw colors kept out of everything except `src/design` |
| `scripts/locks.ts` | Checksums of finished files |
| `scripts/color-math.ts` | Contrast, and color differences with and without color blindness |
| `scripts/tile-geometry.ts` | Works out fields from drawn cities and roads, as an independent check of the catalog |
| `scripts/tile-sheet.ts` | Draws `docs/tile-sheet.svg` |

**Main interface.** `data/` and `schemas/` are the contract between the engine, the Python checker, the experiments and the site. None of them needs another's code to read the files.
