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
