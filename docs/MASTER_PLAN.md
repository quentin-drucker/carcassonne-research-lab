# Carcassonne Research Lab: master plan

Status: approved 2026-12-23.

## 1. The project in one page

**Goal.** Find out by experiment what makes a strategy effective in Carcassonne, and present the answers through a research site built around a 3D medieval miniature board.

**Central idea.** One fast, headless game engine is the only place the rules exist. Experiments, position evaluation, replays and the 3D board all use it, so the site can never show a game that differs from the one that was measured.

**Main research contribution.** Carcassonne's only randomness is the tile draw, and players know exactly which tiles remain. Each turn's change in win probability can therefore be split into two parts:

- **Luck:** the change when the tile is revealed.
- **Decision:** the change caused by where the player puts the tile and the meeple, compared with a fixed reference player. This is the skill part.

Section 8 defines both precisely.

This one measurement supports the questions on luck versus skill, turning points and mistakes. It also drives the evaluation graph in the interface.

**Order of work.** Rules, then a correct engine, then measured baselines, then evaluation, then search agents, then findings. The visual identity is developed alongside the engine, and a small public slice ships early.

**How finished work stays finished.** Every step ends at a gate. Passing it locks what was built behind automated checks (section 5).

## 2. What I found that shapes the plan

### Your earlier projects

| Observed | Used here |
|---|---|
| Catan ran its Python engine in the browser through Pyodide, a download of about 12 MB | Write the engine in the browser's own language, so there is one engine and no large download |
| Catan's experiment command overwrites the committed `results/`, and 85 MB of raw CSVs are in git | Runs can never be overwritten. Git holds summaries and configurations, not raw data |
| Pandemic had a separate rules checker, plus tests proving that it catches broken games | Do this again, more strictly: a second, independent rules implementation |
| Each Pandemic replay page is about 1.3 MB | Store only the moves and rebuild every position with the engine |
| Both projects reused the same seeds across conditions, and Pandemic's site numbers were computed from its results file | Keep both practices |
| Poke the Jelly already uses Vite, Three.js 0.188 and automatic Pages deployment | Use the same toolchain |

### Published research

| Source | Finding | Consequence |
|---|---|---|
| [Ameneyro et al., 2020](https://arxiv.org/abs/2009.12974) | Tree search beat Star2.5, winning 89% of games when moving first and 77% when moving second (70 games each) | Tree search is worth building. Seats must be swapped in every comparison |
| Same paper | Agents were tuned against a random player, which the authors name as a weakness | Tune against a varied pool of agents, never only the random one |
| [2022 study of evolved search formulas](https://arxiv.org/abs/2208.13589) | Rewarding score difference beat rewarding win/loss by 45–4 and 48–2 in 50-game tests, at 400 simulations | Start tree search with score difference, then test that choice ourselves |
| Same paper | Star1 ranked best of the Star algorithms, using 25-game matches | Small samples leave the ranking uncertain. We use far larger ones |

Both papers cover two-player games. A text search of both found no work on win-probability calibration, games with three or more players, or luck versus skill. That is the gap this project can fill, although two papers are not a full literature review. I could not open Heyden's 2009 thesis or Jappert's 2022 thesis, so reading them is a Phase 0 task.

### Your interface mockup

**Keep:** the large 3D view on the left, narrow evaluation rail on the right, timeline directly under the board, evaluation graph below that, dark forest surface and restrained type.

**Change:**

1. **Player colors.** Sage and terracotta are also the colors of grass and roofs, so ownership would disappear into the scenery. Player colors need hues the landscape never uses, plus a distinct shape or pattern for each player.
2. **Visible tiles.** The mockup's scene is attractive, but the tile edges, road connections and meeples cannot be read. Ours must be readable first.
3. **Honest numbers.** "64%" appears only after the estimate has passed a calibration test. Until then the interface shows a points advantage. Changes in probability are written as percentage points.
4. **Game length.** A base game has 71 placements after the starting tile, not 67. The count can be lower if a tile cannot be placed.

The mockup image carries another site's watermark. It is a private mood reference and will not go into the public repository or the site. It is saved as `references/private/`, which git ignores.

### Starting palette

| Color | Contrast on parchment | Contrast on charcoal | Suitable for |
|---|---|---|---|
| Forest `#405B40` | 6.4 | 1.8 | Text on light surfaces |
| Charcoal `#292F2B` | 11.5 | n/a | Text on light surfaces, dark surfaces |
| Terracotta `#A65C43` | 4.2 | 2.8 | Large elements only. Needs a lighter version on dark |
| Earth `#8B7053` | 3.9 | 3.0 | Materials and borders |
| Meadow `#82965A` | 2.7 | 4.2 | Materials, chart fills on dark |
| Sage `#A8B68B` | 1.8 | 6.3 | Text on dark surfaces only |
| Limestone `#B8B2A3` | 1.8 | 6.5 | Text on dark surfaces only |

Normal text needs 4.5. The palette works well for materials, but interface text needs separate light and dark versions of several colors. Earth and terracotta are also too similar to stand for two data series.

## 3. Scope of the game model

**Ruleset `base-v1`.** The main source is the [Complete Annotated Rules 7.3](https://www.dover.nh.gov/Assets/government/city-operations/library/borrow/library-of-things/carcassonne-rules.pdf), which records the original publisher's rulings.

| Rule | Setting |
|---|---|
| Tiles | 72 in 24 types, one of them the fixed starting tile |
| Players and meeples | 2 to 5 players, 7 usable meeples each |
| Turn | Place a tile, optionally place one meeple on that tile, then score |
| Meeple limit | Not allowed on a road, city or field that already holds one. Features can still merge later |
| Finished features | Road 1 per tile. City 2 per tile plus 2 per pennant. Monastery 9 |
| Unfinished features at the end | Road 1 per tile. City 1 per tile plus 1 per pennant. Monastery 1 plus 1 per neighboring tile |
| Fields | 3 points per completed city touching the field, scored only at the end. Farmers never return |
| Shared majority | Every tied player scores in full |
| Tile with no legal position | Removed from the game and replaced by a new draw |
| Order within a turn | A meeple may claim a feature that the tile just completed, if nobody holds it. Scoring follows, and only then do the scored meeples return. They can be used again from the next turn |
| Counting | A tile counts once per feature, even if it touches that feature twice. A completed city counts once per field |
| Tied final score | Shared win. Each of *k* tied players receives 1/*k* of a win |

**Decisions where sources differ:**

- Small two-tile cities score normally. The older exception is no longer in use.
- The 2014 edition removed one pennant and added the abbot. We use the original tiles, without the abbot.
- The 2020 paper returned unplaceable tiles to the bottom of the stack. We follow the annotated rules and offer the paper's version as an option, for replication only.

**Out of scope for 1.0:** expansions, online multiplayer, playing against the computer, and learned neural agents. The last is reconsidered at the end of Phase 6, on evidence.

**Name and artwork.** "Carcassonne" is used only to describe the game being studied. All visuals are original, no publisher artwork or rulebook text is copied, and the site states that it is unofficial. I found no published fan-content policy, so this is a cautious position, not legal clearance.

## 4. Architecture

### Technology choice

| Option | For | Against |
|---|---|---|
| **TypeScript engine, Python statistics (recommended)** | One engine for experiments and browser. No engine download. Fits the Vite and Three.js toolchain | Slower than native code. Speed must be measured |
| Python engine | Matches Catan and Pandemic | Too slow for heavy tree search without extra work, and needs Pyodide in the browser |
| Rust compiled to WebAssembly | Fastest | Rust is not installed here, adds a second toolchain, and slows early research |

The risk is speed, so it gets a measured test in step 1.7. A 1,000-game experiment with 1,000 simulations per move needs about 2.5 billion simulated turns. At 100,000 turns per second per worker, 20 workers would finish in about 21 minutes. **That rate is the minimum.** If an optimized engine misses it, I bring you the Rust decision with the numbers.

### Structure

```
  rules spec ──► engine ──► agents ──► experiments ──► results ──► analysis (Python)
                   │           │                                        │
                   │           └──► evaluation ◄── fitted models ───────┤
                   ▼                    │                               ▼
              game record ──────────────┴──► 3D viewer ──► site ◄── site data (JSON)
                   ▲
        independent rules checker (Python)
```

```
src/engine/        rules, board, features, scoring, seeded randomness (no dependencies)
src/agents/        one file per agent, versioned
src/evaluation/    position features, estimates, luck/skill split
src/experiments/   parallel runner, configurations
src/viewer/        3D scene, camera, overlays, replay state
src/design/        colors, type, materials, chart styles (single source)
src/site/          pages and charts
analysis/          Python statistics and figures
oracle/            independent Python rules checker
assets/            Blender scripts and exported models
fixtures/          locked reference games and screenshots
results/           summaries and manifests (raw data ignored by git)
docs/              rules spec, style guide, methods, decisions
```

**Dependency rule, checked automatically:** the engine imports nothing from the project. Agents import only the engine. Nothing outside `viewer` and `site` may import graphics code.

### Main technical choices

- **Board:** flat numeric arrays. Moves are made and undone in place, so search does not copy the board.
- **Connected features:** union-find with rollback. Each tile side has one center connection and two field connections, which correctly separates fields on both sides of a road.
- **Randomness:** separate seeded streams for tile order, each agent and scenery. Changing an agent or a tree model can never change the tiles drawn.
- **Game record:** ruleset, seeds, agent versions, the full tile order, discarded tiles, moves, and a checksum of the standard state after every turn. Storing the tile order means a second implementation never has to copy our shuffle. Each move is only a few numbers.
- **Live analysis:** the same engine and agents run in a background browser thread.
- **Rendering:** start from Three.js `WebGPURenderer`, which falls back to WebGL 2. Release 188 removed the older ambient occlusion passes, and their replacement works only with this renderer. Shading that never changes is baked into the models, so weaker devices still look right.
- **Models:** a modular kit made by Blender scripts kept in the repository, then assembled by code at runtime. This gives better craftsmanship than pure code geometry and more consistency than downloaded assets.
- **Interface:** plain TypeScript and CSS, as on your earlier sites, with one shared state object for the current turn. Charts are SVG. No framework unless a real need appears.

## 5. How finished work is protected

This applies to every step in the roadmap.

### The step loop

1. **State** the goal and the check that will prove it, before any code.
2. **Build** the smallest version that meets the goal.
3. **Prove** it with that check, using a real run or a real screenshot.
4. **Improve** only what was measured or seen to be weak. Re-run the check.
5. **Run the full gate.** Every earlier check must still pass.
6. **Lock** the result, merge one focused pull request, and update the task list.

### The locks

| Risk | Protection |
|---|---|
| An engine change quietly alters the rules | **Reference games** with stored checksums. Any change fails the gate |
| The engine and its tests share the same misunderstanding | **Independent checker** in Python, written from the rules spec without seeing the engine |
| An improved agent invalidates old results | **Frozen versions.** `greedy@1` never changes. Improvements become `greedy@2` |
| A new experiment overwrites an old one | **Write-once runs.** A finished run is sealed and can never be changed. An interrupted run can resume only with an identical configuration, agent versions and code commit |
| Site numbers drift from the data | Numbers and charts are generated from result files, and the gate checks for mismatches |
| A visual change damages an approved look | **Approved screenshots** from fixed cameras, compared after each visual change |
| Styles diverge | Colors, sizes and materials live only in `src/design`. The gate rejects raw color values elsewhere |
| Speed erodes gradually | **Speed and size budgets**, compared with the last milestone |
| An approved decision gets reopened or forgotten | Decision log with the reason and the evidence |
| A step goes badly wrong | One branch per step and a tag per milestone, so a rollback is small |

**Changing something locked** is allowed only on purpose: its own pull request, the reason, a version bump and a list of affected results. A reference game or approved screenshot is never updated just to make a check pass.

**One command, `npm run gate`,** runs these checks locally and on GitHub before every merge. Independent parts run in parallel. GitHub's machines render 3D differently, so the approved camera views are compared locally before merging any change that affects rendering, and the gate fails if that evidence is missing. The full screenshot set and large rule-checking runs happen at milestones.

## 6. Roadmap

Each phase produces something usable. Phases 1 and 2 can run side by side because they share no files.

```
P0 Foundation ─┬─► P1 Engine ───► P3 Baselines ───► P5 Evaluation ───► P6 Search
               └─► P2 Visual identity
```

| Phase | Needs these gates first |
|---|---|
| 4 Replay viewer | 1 and 2. Step 4.5 also needs 3 |
| 7 Analysis interface | 4, 5 and 6 |
| 8 Research | 6 |
| 9 Release | 7 and 8 |

### Phase 0: Foundation

| Step | Build | Done when |
|---|---|---|
| 0.1 | Repository, project docs in your scaffold format, build and test setup | The gate runs on your computer and on GitHub |
| 0.2 | Rules spec with numbered rules and worked examples in our own words | Every rule has an ID, a source and at least one example. Open cases are listed |
| 0.3 | Formats for the ruleset, tiles, game record, per-turn state and run manifest | Valid examples pass and broken ones are rejected |
| 0.4 | Reading notes on prior work, including the two unread theses if available | Research questions are ranked, each with a way to be proven wrong |

**Gate 0:** you approve the ruleset, the name and the research questions.

### Phase 1: Research engine

| Step | Build | Done when |
|---|---|---|
| 1.1 | Tile catalog | 24 types and 72 tiles match both sources, and every tile is inspected as a drawing |
| 1.2 | Placement and legal moves | Fast results equal a slow brute-force search on random boards |
| 1.3 | Connected roads, cities, fields and monasteries | Incremental tracking equals a full recount after every move and every undo |
| 1.4 | Meeples, majorities and mid-game scoring | Every mid-game worked example in the rules spec passes |
| 1.5 | Final scoring and full games | Every worked example passes, games with 2 to 5 players finish, and all meeples are accounted for |
| 1.6 | Independent Python checker | It agrees on every turn of 10,000 random games. It also catches deliberate errors, including a playable tile that was skipped and a wrong mid-game score |
| 1.7 | Speed pass | At least 100,000 random turns per second per worker, with all checksums unchanged |

**Gate 1:** the engine is locked and the speed decision is made on measured numbers.
**Hard cases to test:** one tile that completes several features, a city touching two fields, looped roads, merges that create ties, a tile touching the same city twice, neighboring monasteries, and an unplaceable final tile.

### Phase 2: Visual identity

| Step | Build | Done when |
|---|---|---|
| 2.1 | Reference board and two or three contrasting directions within the brief | You pick one |
| 2.2 | Style guide and design values: color, type, spacing, icons, charts | Text passes contrast. Player colors remain distinct under simulated color blindness and against terrain |
| 2.3 | Renderer test: the same simple scene, with baked and live shading | One approach is chosen from measured frame times and screenshots |
| 2.4 | Small model kit: wall, tower, gate, two houses, monastery, road, fence, trees, hedge, meeple | All share scale, detail and materials when viewed side by side |
| 2.5 | **Diorama of about nine connected tiles** | It reads clearly from above, at the default angle and close up. Someone can trace each road, city and field correctly |

**Gate 2:** you approve the diorama. Its screenshots become the visual reference. Full asset production does not start before this.

**Art rules set from the start**

- *Strategic information comes first.* City walls follow the real city boundary. Roads look continuous only where they connect. Decoration never crosses a feature boundary or hides a meeple.
- *Two layers.* The rules layer is exact. The scenery layer varies by seed and can be switched off.
- *Light.* One soft daylight setup, matte materials, no bloom.
- *Camera.* A long-lens, near-isometric default for the miniature look, plus an exact top-down view for analysis.

### Phase 3: Baseline agents and first experiments

| Step | Build | Done when |
|---|---|---|
| 3.1 | Agent interface and the random agent | The same seed and version always give the same game |
| 3.2 | Parallel runner with write-once results that resumes after interruption | An interrupted run and an uninterrupted one give identical results. Resuming with changed settings or code is refused |
| 3.3 | Greedy, meeple-saving, long-term, blocking and balanced agents | Each beats random, and measurements confirm it behaves as its name says |
| 3.4 | Statistics: paired comparisons, intervals, ratings | Synthetic data with known answers, including ties and correlated games, gives the correct results |
| 3.5 | **First results:** seat advantage and a round-robin tournament | Published with sample sizes, intervals and limitations |

**Gate 3:** the first reproducible findings, before any advanced agent exists.

### Phase 4: Replay viewer and first public release

| Step | Build | Done when |
|---|---|---|
| 4.1 | Full tile coverage from the approved kit | All 24 types pass the tracing test in every rotation |
| 4.2 | Board assembly with seeded scenery | The same game always looks the same. Seams are invisible at normal zoom |
| 4.3 | Camera controls, tile and feature selection | Works with mouse, touch and keyboard |
| 4.4 | Replay: play, step, jump, speed | Jumping to any turn gives exactly the same state as stepping to it |
| 4.5 | Page data format, site shell, first replay and first results on GitHub Pages | Checked on desktop and phone sizes |

**Gate 4:** a public vertical slice. Budgets on a full 72-tile board: 60 frames per second on your laptop, at least 30 on a mid-range device, and a first load under 10 MB.

### Phase 5: Position evaluation

| Step | Build | Done when |
|---|---|---|
| 5.1 | Position features: score, meeples, open features, completion odds from the remaining tiles, field value | Each is tested on hand-made positions |
| 5.2 | Three estimators: points heuristic, statistical model, simulated futures | All three are compared on the same unseen games |
| 5.3 | Calibration by game phase, player count and opponent | Reliability charts, with errors reported for agents absent from training |
| 5.4 | Luck and decision split for each turn | Both parts match exact values on small endgames that can be fully enumerated, and luck averages to zero. Tolerances are fixed in advance |

**Gate 5:** a percentage may appear in the interface only where calibration passes. The error limit is fixed before the test data is examined. Everywhere else the site shows a points advantage.

### Phase 6: Search agents

| Step | Build | Done when |
|---|---|---|
| 6.1 | Simple Monte Carlo agent | Beats the best Phase 3 agent, or the failure is explained |
| 6.2 | Monte Carlo tree search with tile draws as chance events | Playing strength rises with more simulations |
| 6.3 | Measured comparisons: reward type, simulation policy, exploration | Tuned against a pool, confirmed on fresh seeds and unseen opponents |
| 6.4 | Move analysis: ranked alternatives and mistake size | A move is called a mistake only when the gap holds up on fresh simulations, because the apparent best move is partly chosen by luck |

**Gate 6:** a written decision on whether machine learning would answer a question that search cannot. The default is no.

### Phase 7: Analysis interface

| Step | Build | Done when |
|---|---|---|
| 7.1 | Evaluation rail, scoreboard and synchronized graph | Board, timeline, graph and scores always show the same turn, verified by an automated test |
| 7.2 | Core overlays: ownership, open edges, legal placements, move values | Each toggles independently, and the default view stays clean |
| 7.3 | Decision panel: chosen move, better options, reasons | Every explanation comes from computed values, not written guesses |
| 7.4 | Turning points and jumps from charts to replays | Each link opens the correct game and turn |
| 7.5 | View for three or more players | A stacked probability band is compared with alternatives and one is chosen |
| 7.6 | Live analysis in the browser | The page stays responsive while the search runs |

**Gate 7:** a first-time visitor can say who is winning, why, and which move mattered most.

### Phase 8: Research campaign

The questions in section 8 run one at a time. Each has a written plan before the run, a small pilot, a full run on fresh seeds, and a finding linked to an example replay. Large sweeps are costed from the pilot and brought to you first.

**Gate 8:** every main question has an answer, a null result, or a stated reason why it stays open.

### Phase 9: Findings and release 1.0

Write the methodology and findings pages, connect every claim to its data and a replay, then check accessibility, performance, phones and links. An independent review compares each claim with its evidence.

**Gate 9:** a clean copy of the repository reproduces the published tables from the saved configurations. Tag 1.0.

## 7. Who does the work

**Default: one Claude session, working in order.** Most steps depend on the one before and share the same context. Extra agents save waiting time, not tokens, because each must first load the project. While preparing this plan, two web-reading subagents used about 187,000 tokens and could not read the key PDFs. A short local script then extracted the text.

**A helper is used only if one of these is true:**

- *Independence matters:* a second mind is likely to catch what the first would miss.
- *The work is separate:* it has its own files, a fixed interface and its own tests, and needs only a short brief.
- *It keeps bulk out of the main session:* long documents or logs where only the conclusion matters.

**Planned uses**

| Where | Helper | Why it pays |
|---|---|---|
| 1.6 Python rules checker, alongside 1.2 to 1.5 | **Codex, implementing** | The best case in the project. It needs only the rules spec, the record format and the tile catalog from 1.1, all locked first, and a different model is less likely to repeat Claude's misreading |
| Gate 1: connections and scoring | Codex, reviewing | Every later result depends on this code |
| Gate 3: runner and statistics | Codex, reviewing | Your earlier Codex reviews found real defects in this kind of code |
| Gate 5: calibration and data splits | Codex, reviewing | Leaked test data is easy to miss from the inside |
| Gate 9: published claims against data | Codex, reviewing | Independent check before release |
| 0.4 Theses and papers | One Claude subagent, only if they are long | Returns a page of notes and keeps the full text out of the main session |

**Optional, to save time**

| Where | Condition |
|---|---|
| Phases 1 and 2 as two sessions | They share no files, but both need your attention. Worth it only if you want art and engine to progress together |
| 4.5 site shell alongside 4.1 to 4.4 | Only after the style guide and page data formats are locked |

**Deliberately not split**

| Work | Reason |
|---|---|
| Engine steps 1.1 to 1.5 | Each builds directly on the last |
| Models and art | One hand keeps one style, and Blender is a single live program |
| The five baseline agents | Small files with shared ideas. Explaining them five times costs more than writing them |
| Interface synchronization | One shared state, and conflicts are likely |
| Large experiments | These need parallel *processors*, not agents. The runner uses the CPU cores and no tokens |

**Limits:** normally one helper at a time and never more than two. Helpers do not start helpers. Two writers never share a file, and each works in an isolated copy. Claude reads every change and re-runs the gate before merging. If Codex is unavailable, work continues and the missing review is reported. Codex draws on your ChatGPT plan instead of your Claude usage, so it moves cost rather than removing it.

## 8. Research program

| # | Question | Method | Phase |
|---|---|---|---|
| R1 | How large is the seat advantage, and does it shrink with skill or more players? In a two-player game with no discarded tiles, the first player gets 36 turns and the second 35 | Same tile order, seats rotated | 3, 8 |
| R2 | How much of the result is luck and how much is skill? | Two separate measures: total luck and decision change per game, and how much results vary across tile orders versus across agents | 5, 8 |
| R3 | What is a free meeple worth, and when? | Change one position by one meeple and compare the outcomes | 5, 8 |
| R4 | When do fields pay off? | Limit when farmers may be placed. Also run with fields disabled | 8 |
| R5 | When is blocking better than scoring? | Vary the blocking weight by game phase and score gap | 8 |
| R6 | Immediate points or long-term investment? | Same method, varying the planning horizon | 8 |
| R7 | Which position features predict victory? | Statistical model with features removed one at a time | 5, 8 |
| R8 | Where do games turn? | Turns with the largest skill changes, by phase and type | 6, 8 |
| R9 | What changes with 3 to 5 players? | Repeat the key experiments and test whether the rankings hold | 8 |

**The luck and decision split, defined**

Choose one reference player and keep it fixed. For every turn, estimate every player's expected share of the win at three moments, assuming the reference player makes all later moves:

1. *Before* the tile is drawn, averaged over all remaining tiles.
2. *After the draw*, if the reference player chose the move.
3. *After the actual move.*

Luck is 2 minus 1. Decision is 3 minus 2. Opponents' turns are included, and a discarded tile counts as luck. A positive decision value means the move was better than the reference player's. Results depend on that reference, so key findings are repeated with a second one.

**Standards for every experiment**

- Compare agents on the same tile order with every seat rotation. Treat each group of matched games as one sample.
- For scale, measuring one agent's win rate with 95% confidence needs about 1,070 independent games for ±3 points, 2,400 for ±2 and 9,600 for ±1. Comparisons between agents are sized from the variation seen in the pilot, because they can need more.
- Keep separate seed ranges for tuning, testing and confirmation.
- Keep all games that share a tile order in the same data split, so training never sees a test deck.
- With three or more players, randomize who sits next to whom, since rotating seats alone keeps the same order.
- Correct for multiple comparisons when many agents are compared.
- Report every run, including null and unwelcome results.
- Keep prediction and cause apart. R7 shows what predicts winning. Only controlled changes, as in R3 to R6, show what causes it.

**Limits to state openly**

- Results describe play among our agents, not perfect play or human play. Repeating key findings across different agent pools reduces this risk but does not remove it.
- A win probability assumes particular players from that position onward. The interface will say which.
- With three or more players, one player's choice can decide which opponent wins, so two-player strength does not transfer automatically.

## 9. Site plan

| Page | Purpose | Arrives |
|---|---|---|
| Overview | The question, the main findings and one striking board | 4, final in 9 |
| Analysis | The 3D board with evaluation, timeline and overlays | 4, complete in 7 |
| Replays | Selected games, filtered by agent and by what they show | 4 |
| Agents | How each one thinks, and how they compare | 4 |
| Results | Interactive charts with uncertainty and sample sizes | 4, grows through 8 |
| Method | Rules, engine checks, statistics and limitations | 5 |
| Findings | Conclusions, each linked to data and a replay | 8 |

**Two surfaces, one identity.** Analysis pages use deep forest and charcoal, so the board stands out. Reading pages use parchment. Both share the same type, icons, chart style and agent colors. Medieval character comes from the miniature world, not from decorative fonts.

**Analysis page:** board about 70% of the width, evaluation rail on the right, timeline attached to the board, graph below, decision panel collapsed by default. On phones the board comes first, followed by a compact score strip.

## 10. Main risks

| Risk | Early warning | Response |
|---|---|---|
| Field connections or scoring are subtly wrong | The two rule implementations disagree | Stop all experiments until resolved |
| The engine is too slow for tree search | Step 1.7 misses its target | Optimize the measured bottleneck, then decide on Rust |
| The art takes over the project | Phase 2 expands beyond the small kit | Nine-tile limit until you approve the look |
| The board is beautiful but unreadable | The tracing test fails | Remove scenery before touching the rules layer |
| Win probabilities look precise but are not | Calibration fails with unfamiliar agents | Show a points advantage |
| Strong agents share a blind spot | Findings change with the agent pool | Report the finding as dependent on the pool |
| Phones cannot run the full scene | The frame rate falls below budget | Reduced quality tier, or the top-down view |
| The scope grows | A step has no research question or gate behind it | It goes to the later list |

## 11. Your decisions and mine

**Yours:** the ruleset, name and research questions (Gate 0), the art direction and diorama (Gate 2), any move to Rust, machine learning, large compute runs, and changes to published findings.

**Mine, recorded in the decision log:** libraries, data structures, file layout, test design, statistics and routine merges.

**Defaults I will use unless you object:**

- Project and site name "Carcassonne Research Lab", repository `carcassonne-research-lab`
- Folder `C:\Users\qdruc\Projects\carcassonne-research-lab`
- Private repository until Gate 4, then public with the first site release
- Full project scaffold, since this is long-lived and has several parts
- MIT license for the code
- Two-player games as the main research setting, with 3 to 5 players supported by the engine from the start

## 12. First session after approval

Only Phase 0 and step 1.1:

1. Create the repository, scaffold and gate.
2. Write the rules spec and the data formats.
3. Build the tile catalog, with a drawn sheet of all 24 tiles for you to inspect.

**It ends with** a passing gate, a readable ruleset for your approval and a verified tile sheet. It includes no agents, no 3D and no website.

## Appendix: coverage of your brief

| Brief section | Covered in |
|---|---|
| 1 Vision | 1 |
| 2 Initialization | 2, Phase 0 |
| 3 Research objectives | 8 |
| 4 Simulation framework | 3, 4, Phase 1 |
| 5 AI players | Phases 3 and 6 |
| 6 Evaluation function | Phase 5, step 6.4 |
| 7 Visual identity | 2 (palette), Phase 2 |
| 8 3D platform | 4, Phase 4, step 7.2 |
| 9 Replay system | Steps 4.4, 7.1 and 7.4 |
| 10 Live analysis | Phase 7 |
| 11 Website | 9, step 4.5 |
| 12 Data visualization | Step 2.2, Phase 7, 9 |
| 13 Experimental methodology | Phase 3, 8 |
| 14 Findings | Phases 8 and 9 |
| 15 Development philosophy | 5, 7 |
| 16 Initial deliverables | 1–3, 5 and 9 are addressed in this plan. 4 is Phase 0. 6–8 are Phase 2. 10 is Phase 1 |
