@AGENTS.md

<!-- Claude Code only. Shared rules live in AGENTS.md (imported above), so don't repeat them here.
     Keep this short: it loads every session. -->

## Claude Code

- Project skills in `skills/` are not auto-loaded by Claude Code. Check [skills/README.md](skills/README.md) when a task matches. To make one a native `/command`, copy its folder to `.claude/skills/`.
- When to use subagents or Codex: section 7 of [docs/MASTER_PLAN.md](docs/MASTER_PLAN.md). The default is none.
