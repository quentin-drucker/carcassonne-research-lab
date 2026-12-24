# Carcassonne Research Lab: decisions

<!-- Chronological record of meaningful technical and design decisions. Append new entries at the bottom; never rewrite old ones.
     If a decision is reversed, add a new entry and mark the old one "Superseded by D-xxx".
     Record a decision when there were real alternatives, it is costly to reverse, or someone will later ask "why?".
     Search this file instead of reading it all. -->

## Template

```
## D-000 — Title (YYYY-MM-DD)
Status: accepted | superseded by D-xxx
Context: what forced a choice.
Decision: what we chose.
Alternatives: what else was considered and why not.
Trade-offs: what we give up.
```

## D-001 — Keep a project knowledge base (2026-12-23)

Status: accepted
Context: The project is developed with AI agents across many sessions; context is lost between them.
Decision: Keep shared agent instructions in AGENTS.md (imported by CLAUDE.md) and project knowledge in PROJECT, ARCHITECTURE, TASKS, DECISIONS and LESSONS.
Alternatives: Instructions only in CLAUDE.md (Claude-only); no docs (context re-derived each session).
Trade-offs: Docs must be kept up to date, or they mislead.

## D-002 — One TypeScript engine, with Python for statistics (2026-12-23)

Status: accepted
Context: Experiments and the website need the same rules. Catan needed a large Python download in the browser.
Decision: Write the engine in TypeScript and run it on Node and in the browser. Use Python for statistics and the independent checker.
Alternatives: Python with Pyodide (large download, slow for tree search). Rust with WebAssembly (fastest, but a second toolchain that is not installed).
Trade-offs: Slower than native code. Step 1.7 requires 100,000 random turns per second per worker. Below that, Rust is reconsidered.

## D-003 — Original tile set and current scoring (2026-12-23)

Status: accepted, confirmed at Gate 0
Context: Editions differ in pennants, small cities, field scoring and tiles that cannot be placed.
Decision: The original 72 tiles, no small-city exception, 3 points per completed city for each field, and unplaceable tiles removed.
Alternatives: The 2014 tiles (one pennant fewer, plus the abbot). Returning tiles to the bottom of the stack, as in the 2020 paper.
Trade-offs: Our results are not directly comparable with that paper unless its rule is switched on.

## D-004 — Game records store the full tile order (2026-12-23)

Status: accepted
Context: The independent checker must replay games without copying our shuffle, and must notice a skipped tile.
Decision: Store the 71-tile deck, the discarded tiles and a hash of the state after every turn.
Alternatives: Store only the seed (ties every reader to our random number code).
Trade-offs: Slightly larger records.

## D-005 — Identical rotations count as one move (2026-12-23)

Status: accepted
Context: Turning a straight road by half changes nothing. Listing both would make a random agent favor symmetric tiles' positions and make search repeat work.
Decision: Move lists contain each distinct orientation once. Replays may still use any of the four rotations.
Alternatives: List all four rotations.
Trade-offs: The number of moves per turn is not comparable with studies that count all rotations.

## D-006 — The TypeScript engine is fast enough (2026-12-23)

Status: accepted
Context: Step 1.7 asked for at least 100,000 random turns per second per worker. Below that, Rust would be reconsidered.
Decision: Keep TypeScript and optimize nothing now. Full games, with meeples, scoring and undo, ran at 1.17 million turns per second on one core. With 20 workers at once, the slowest still ran at 0.85 million (Core Ultra 9 275HX, Node 24.20, `node scripts/speed.ts`).
Alternatives: Rust with WebAssembly. Further tuning of the TypeScript code.
Trade-offs: Agents that evaluate positions will be slower than random play. Measure again when tree search arrives.

## D-007 — The painted miniature (2026-12-23)

Status: accepted
Context: Step 2.1 compared three looks for the same nine tiles: painted model, carved wood and soft clay.
Decision: Quentin chose the painted model. Grass and small details stay calm, so roads and meeples stand out.
Alternatives: Carved wood (clearest, but no green countryside). Soft clay (simple, but toy-like).
Trade-offs: The most modeling work, and the most care needed to keep the board readable.

## D-008 — One color per player on every surface (2026-12-23)

Status: colors replaced by D-016. One color and emblem per player still holds
Context: Player colors must differ from each other and from the terrain, also for color-blind viewers, and work beside the dark interface. The magenta used in the first renders turned stone gray without green cones.
Decision: Blue, gold, magenta, white and sky, each with its own emblem. They were found by searching about 2,000 colors. The gate checks the distances. Agents in charts use a separate set of four colors per surface.
Alternatives: Separate light and dark versions (breaks a player's identity between board and charts). Black (invisible on the dark interface). Red and green (lost in roofs and grass).
Trade-offs: On light pages, player marks need a dark outline.

## D-009 — Contact shading is baked (2026-12-23)

Status: accepted
Context: Step 2.3 drew the same board with no contact shading, with baked shading, and with two live methods (SSAO and GTAO), in WebGPU and in WebGL 2.
Decision: Bake it. One top-down shade picture darkens the ground around everything that stands on it and fades with height. Shadows from the sun are drawn only when the board changes. Keep `WebGPURenderer`, whose WebGL 2 fallback drew every mode.
Evidence: 72 tiles on integrated Intel graphics at 2560 by 1600: baked 11.1 ms per frame, no shading 10.6, SSAO 23.5, GTAO 24.1. The limit for 60 frames per second is 16.7. The pictures are hard to tell apart. Details: `prototypes/2026-12-renderer-test/`.
Alternatives: Live shading only on fast devices (two looks to maintain for little visible gain).
Trade-offs: The shade picture must be redrawn around each new tile. Undersides, such as eaves, need shading in the models. Phones are not tested yet.

## D-010 — Models are modeled stone by stone and painted, without textures (2026-12-23)

Status: accepted
Context: Quentin compared two options for each of four samples and chose column A: small stones, red clay tiles, separate leaves, plain meeples.
Decision: `assets/kit.py` builds every model from separate stones, tiles, beams and leaves. Color, dark wash and light edges are stored in the vertex colors, so there are no texture files and all models share one material. Meeples are white and tinted by the viewer.
Evidence: About 3.3 million triangles, estimated for a full 72-tile board, took 13.5 to 14.2 ms per frame on integrated Intel graphics at 2560 by 1600. The limit for 60 frames per second is 16.7.
Alternatives: Large blocks, brown shingles, smooth trees, meeples with an emblem (all rejected by Quentin). Simpler models for distant views (not needed at this speed).
Trade-offs: Meeples show their player by color alone on the board, so labels or overlays must repeat it with the emblem. If phones are too slow, simpler distant models come first.

## D-011 — The board is laid out by rules first, scenery second (2026-12-23)

Status: accepted
Context: The diorama must look handmade and still let anyone trace every road, city and field.
Decision: Walls, gates, roads, keeps, wells and monasteries follow the tile exactly. Houses, plants and crops are seeded scenery that keeps away from every border, gives way to meeples, and can be switched off. The viewer has its own shape code, so `scripts/tile-geometry.ts` stays an independent check. Node strips the types while serving the page, so there is no build step yet.
Alternatives: One finished model per tile type (24 large files, and every copy looks the same). Sharing the drawing code (a mistake in it would then go unnoticed).
Trade-offs: Publishing the website will need a small build step. That is a Phase 4 choice.

## D-012 — Strategies change one thing about greedy at a time (2026-12-23)

Status: accepted
Context: The baseline agents should show what a strategic idea is worth, not only which program wins.
Decision: One evaluation with three weights (promise, meeple, rival). Greedy has all three at 0. Saver, builder and blocker each switch on one, and balanced switches on all. The weights are untuned round numbers, stated openly.
Evidence: On 1,000 matched decks each agent shows its named behavior clearly (docs/agents.md).
Alternatives: Five separately designed agents (a difference would have many possible causes). Tuning now (the sweeps of Phase 8 answer that with proper samples).
Trade-offs: The agents share blind spots, such as fields valued only by cities already completed.

## D-013 — One deck is one sample (2026-12-23)

Status: accepted
Context: Every pairing plays each deck from every seat. Games on one deck share their luck.
Decision: All statistics first average the games of a deck, then compare decks. Ratings use a "sandwich" estimate with the same rule. The code uses only Python's standard library.
Evidence: On made-up data with four fully dependent games per deck, 95% intervals per deck contained the truth 94.7% of the time, and intervals per game 66%.
Alternatives: Resampling decks many times (slower, same answer at these sizes). Statistics packages (a new dependency for about 150 lines).
Trade-offs: At least 30 decks are needed for an interval.

## D-014 — The site is plain HTML written from the result data (2026-12-23)

Status: accepted
Context: The first public pages need text, two charts and the replay, and their numbers must not drift from the results.
Decision: A script writes the reading pages as static HTML from one data file, and esbuild bundles the replay. Tests compare the data file with the findings report, and with the raw games where those exist.
Alternatives: Vite, as planned (it brings esbuild or a similar bundler plus a second development server, and `npm run view` already serves the source). Drawing the pages in the browser (slower, and empty without scripts).
Trade-offs: No automatic page reload while editing.

## D-015 — Thinking ahead by sampled futures, not a search tree (2026-12-23)

Status: accepted
Context: Quentin asked for players that think further than one turn. A turn has about 40 to 70 legal moves and up to 24 tiles can follow.
Decision: Rank the moves by a tuned judgment, then try the best 8 (master: 16) in sampled futures of 6 turns, dropping the worse half after each round. The value of a future is the difference in points from the strongest opponent.
Evidence: 95% against the same judgment without looking ahead on 48 pilot decks. No clear gain beyond 6 turns (docs/agents.md).
Alternatives: Monte Carlo tree search (step 6.2). With so many moves and tiles a tree rarely visits the same position twice, so it would mostly repeat this with more bookkeeping. Playing every future to the end (far slower, and 16 turns were no better than 6). Machine learning (a later, separate decision).
Trade-offs: The player assumes others judge as it does. A tree could still win where one exact reply matters, which stays untested.

## D-016 — Player colors are those of the real meeples (2026-12-24)

Status: accepted
Context: Quentin asked for the colors of the classic set everywhere: pages, charts, replays and pictures.
Decision: Red, blue, yellow, black and green, measured on photos of Quentin's meeples, in one list (`WOOD` in `src/design/tokens.ts`). Chart colors and the worse-to-better scale use the same hues. Emblems and outlines carry what the colors cannot.
Evidence: The first four stay at least 13 apart under every simulated color blindness. Green is only 3 from red and 4 from blue there, where 8 is the aim, so it is the last seat and the design test no longer asks that of it.
Alternatives: Keep the searched colors of D-008 (better for color-blind viewers, but not the game on the table).
Trade-offs: With five players, a color-blind viewer needs the emblems beside the board. The meeples on the board have none.
