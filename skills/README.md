# Project skills

<!-- Reusable procedures for this project, readable by any agent. One folder per skill. -->

Each skill is a folder with a `SKILL.md` in the [Agent Skills](https://agentskills.io) format:

```
skills/release-build/
├── SKILL.md        # frontmatter `name` + `description` (when to use), then the steps
└── scripts/        # optional helpers the steps call
```

**Discovery.** No agent auto-loads this root `skills/` folder. Agents find skills through the index below, which AGENTS.md points to. For native loading, copy or symlink a skill folder:

- Claude Code: `.claude/skills/<name>/` (becomes `/<name>`)
- OpenAI Codex: `.agents/skills/<name>/`

Keep the copy here as the source of truth.

**When to write one.** A procedure done twice that will be done again, with steps that are easy to get wrong (release, data migration, asset import, benchmark run).

## Index

| Skill | Use when |
|---|---|
| _none yet_ | |
