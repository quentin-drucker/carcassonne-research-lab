# Carcassonne Research Lab: project specification

The full plan, with scope, phases and gates, is in [docs/MASTER_PLAN.md](docs/MASTER_PLAN.md). This page is the short version.

## Purpose

Find out by experiment what makes a strategy effective in Carcassonne, and present the answers so that people can explore them.

## Audience

- Visitors who want to understand the findings without reading code
- Technical readers who want to check the method
- People viewing the work as a portfolio piece

## Objectives

- A correct, fast and reproducible simulator
- Agents compared fairly, with uncertainty reported
- A position evaluation that is honest about its accuracy
- One visual identity across the 3D board, charts and site

## Scope

**In:** the base game with 2 to 5 players, simulated agents, replays, analysis and findings.

**Out for 1.0:** expansions, online play, playing against the computer, learned neural agents (reconsidered at Gate 6).

## Constraints

- Hosted on GitHub Pages, so the site has no server
- Original artwork only, and clearly unofficial
- Full board: 60 frames per second on the development laptop, 30 on a mid-range device, first load under 10 MB

## Success

A clean copy of the repository reproduces every published number, and a first-time visitor can say who is winning a game, why, and which move mattered most.
