# Carcassonne Research Lab: agent instructions

<!-- Shared instructions for every AI coding agent (Claude Code, Codex, others).
     This file loads at the start of every session: keep it under ~100 lines.
     Put detail in the documents below and link to them. "TBD" = not decided yet; ask, don't invent. -->

## What this is

A research platform that simulates Carcassonne to find out what makes strategies effective, and presents the results on a site with a 3D miniature board. Stage: foundation. The approved roadmap and its gates are in [docs/MASTER_PLAN.md](docs/MASTER_PLAN.md). Full spec: [PROJECT.md](PROJECT.md).

## Read before working (only what the task needs)

| Before you… | Read |
|---|---|
| start any substantial task | [PROJECT.md](PROJECT.md) (goals, scope) and [TASKS.md](TASKS.md) (what is active) |
| write or change game logic | [docs/rules-spec.md](docs/rules-spec.md) and [docs/formats.md](docs/formats.md) |
| run or interpret an experiment | [docs/research-questions.md](docs/research-questions.md) and master plan section 8 |
| add dependencies, move code, change interfaces | [ARCHITECTURE.md](ARCHITECTURE.md) |
| reopen a settled question | [DECISIONS.md](DECISIONS.md) — search it, don't read it all |
| do something that went wrong before | [LESSONS.md](LESSONS.md) and [skills/](skills/README.md) |

`references/`, `artifacts/` and old DECISIONS entries are large or historical: open them only when the task needs them.

## Conventions

- Stack: TypeScript on Node 24, run directly without a build step. Python (uv) for statistics and the independent rules checker. Three.js and Blender from Phase 2
- Everything at once: `npm run gate`. It must pass before every merge
- Test: `npm test` (files in `tests/*.test.ts`)
- Style: strict TypeScript. American English. Tests name the rule IDs they cover
- Secrets: never in code or docs. Use environment variables or untracked local config.
- External agents: auto <!-- off = never send this project to another AI provider (e.g. Claude delegating to Codex); ask = only when the user asks; auto = the primary agent decides -->

## Working rules

- Production code lives in `src/`. `scripts/check-boundaries.ts` defines which module may import which. Throwaway spikes go in `prototypes/` and are never imported by production code. Measured experiment runs (configs, results), when needed, go in `experiments/` (experiment-management skill).
- Generated output (screenshots, logs, renders, reports) goes in `artifacts/`.
- One roadmap step per branch and pull request. State the check that will prove it before writing code.
- Files in `locks.json` are finished. Change one only on purpose, by the steps in docs/formats.md.
- Never edit a reference game, pinned hash or approved screenshot just to make a check pass.
- The Python checker is written from the rules spec alone. Do not show its author the engine code.
- Behavior changes come with tests. Run them before calling work done.
- Quentin decides how 3D models look. Show rendered options, or a sample of a new kind of model, and wait for a go-ahead before building more in that style.
- Ask before large restructures, new dependencies, or deleting files.

## Keeping the knowledge base true

Update docs in the same change as the work — only when it matters:

- **TASKS.md** — move items when they start or finish. "Done" means verified, not just written.
- **ARCHITECTURE.md** — when components, dependencies, data flow or interfaces change.
- **DECISIONS.md** — append when choosing between real alternatives or reversing an earlier choice.
- **LESSONS.md** — when a mistake or correction is likely to recur.
- **skills/** — when a procedure has been done twice and will be done again, write it up as a skill.

Skip doc updates for minor changes. Prefer editing or deleting stale text over appending more.

## Project skills

Reusable procedures live in `skills/<name>/SKILL.md` (Agent Skills format). Index: [skills/README.md](skills/README.md). Read a skill when its description matches your task.
