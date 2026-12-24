// The reading pages of the site as HTML. Every measured number comes from the two files in data/site/.
import results from "../../data/site/first-results.json" with { type: "json" };
import tables from "../../data/site/table-results.json" with { type: "json" };
import { PLAYERS, THEMES, cssVariables } from "../design/tokens.ts";
import { sizeChart } from "./sizes.ts";

const { tournament, seats } = results;
const REPOSITORY = "https://github.com/quentin-drucker/carcassonne-research-lab";

const title = (name: string) => name[0]!.toUpperCase() + name.slice(1);
const percent = (share: number, digits = 0) => `${(100 * share).toFixed(digits)}%`;
/** Rounded outward, so that 99.98% is not shown as certain. */
const range = (low: number, high: number) => `${(Math.floor(1000 * low) / 10).toFixed(1)}% to ${(Math.ceil(1000 * high) / 10).toFixed(1)}%`;
const count = (n: number) => n.toLocaleString("en-US");

/** How often `a` beats `b`, among the simple players or in another tournament. */
export function winShare(a: string, b: string, pairs = tournament.pairs): { share: number; low: number; high: number } {
  const same = pairs.find((p) => p.a === a && p.b === b);
  if (same) return same;
  const other = pairs.find((p) => p.a === b && p.b === a)!;
  return { share: 1 - other.share, low: 1 - other.high, high: 1 - other.low };
}
const firstSeat = (agent: string, players: number) => seats.find((r) => r.agent === agent && r.players === players)!.seats[0]!;
const strategies = tournament.agents.filter((a) => a !== "random");
const { duels } = tables;
const duel = (a: string, b: string) => winShare(a, b, duels.pairs);
const total = (rows: readonly { games: number }[]) => rows.reduce((n, r) => n + r.games, 0);
const thinkingGames = duels.games + total(tables.experts), games = tournament.games + total(seats) + total(tables.simple) + thinkingGames;
/** Share of wins at a table of a given size. */
const at = (rows: typeof tables.simple | typeof tables.experts, players: number, name: string) => (rows.find((r) => r.players === players)!.shares as Record<string, { share: number }>)[name]!.share;
const thinkers = [...duels.agents].sort((a, b) => strength(b) - strength(a));
function strength(a: string): number { return duels.agents.reduce((n, b) => n + (a === b ? 0 : duel(a, b).share), 0); }

const IDEAS: Record<string, string> = {
  balanced: "Looks only at the current turn, but weighs points, what unfinished cities and monasteries may bring, meeples in hand and its strongest opponent",
  blocker: "Greedy, but it also counts its strongest opponent's points against itself",
  builder: "Greedy, but it also values what its unfinished cities and monasteries may still bring",
  saver: "Greedy, but it also values every meeple it still has in hand",
  greedy: "Takes the move with the most points right now",
  master: "The expert with twice as many moves and futures",
  expert: "Tries its best-looking moves in several possible futures, 6 turns ahead, and keeps the one that turns out best",
  realist: "The expert, but it counts only points already on the board, not what cities and fields may still bring",
  spender: "The expert, but a meeple in hand is worth nothing to it",
  loner: "The expert, but it ignores its opponents",
  instinct: "Judges a position like the expert, but does not look ahead",
};

function page(root: string, current: string, heading: string, description: string, body: string): string {
  const link = (path: string, name: string) => `<a href="${root}${path}"${name === current ? ' aria-current="page"' : ""}>${name}</a>`;
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${heading}</title><meta name="description" content="${description}">
<link rel="stylesheet" href="${root}site.css"><style>:root{${cssVariables(THEMES.reading)}}</style>
<header><a class="home" href="${root}">Carcassonne Research Lab</a><nav aria-label="Site">${link("", "Overview")}${link("replay/", "Replay")}${link("replay/?play", "Play")}${link("follow/", "Real game")}${link("results/", "Results")}</nav></header>
<main>${body}</main>
<footer><p>An independent, unofficial research project by Quentin Drucker. It is not affiliated with or endorsed by the game's designer or publishers. All artwork here is original, except for the photo of a real game in the trailer.</p><p><a href="${REPOSITORY}">Code, data and methods on GitHub</a></p></footer>
</html>
`;
}

export function overview(): string {
  const equal = firstSeat("balanced", 2);
  return page("", "Overview", "Carcassonne Research Lab", "What makes a strategy win at Carcassonne? Answers from simulated games, on a 3D miniature board.", `
<div class="opening"><h1>What makes a strategy win at Carcassonne?</h1>
<p>I let computer players meet in ${count(games)} simulated games. Some follow one simple idea, others think six turns ahead, so the results show what each skill is worth.</p></div>
<a class="board" href="replay/?game=experts-4"><img src="board.jpg" width="1600" height="940" alt="A finished game as a miniature landscape on an oak table: walled cities, roads, fields and the meeples of four players"><span>Watch these four players</span></a>
<section><h2>See it in 38 seconds</h2><video class="trailer" src="trailer.mp4" poster="trailer-poster.jpg" width="1920" height="1080" controls playsinline preload="none" aria-label="Trailer: the 3D board, a replay, a game against the computer, a real board read from a photo, and the results. Music, no speech."></video></section>
<section class="findings"><h2>Findings</h2>
<article><h3>Thinking ahead is worth the most</h3><p>The expert imagines possible futures before it moves. It won ${percent(duel("expert", "instinct").share)} of its games against a player that judges positions the same way but does not look ahead.</p></article>
<article><h3>With two players, combining ideas beats any single one</h3><p>Among the simple players, one that collects points, invests, saves meeples and blocks at the same time won ${percent(Math.min(...strategies.slice(1).map((b) => winShare("balanced", b).share)))} to ${percent(Math.max(...strategies.slice(1).map((b) => winShare("balanced", b).share)))} of its games against each player that has only one or none of the last three.</p></article>
<article><h3>Watch your opponent, not only your points</h3><p>The loner thinks ahead like the expert but ignores its opponent. It scores more points on average, ${duels.points.loner.toFixed(0)} against ${duels.points.expert.toFixed(0)}, and still wins only ${percent(duel("loner", "expert").share)} of the games between them.</p></article>
<article><h3>The best simple strategy depends on the table</h3><p>Balanced play wins ${percent(at(tables.simple, 3, "balanced"))} of its games with three players, but only ${percent(at(tables.simple, 5, "balanced"))} with five, where an equal share is 20%. Saving meeples probably costs too much when you get only about 14 turns.</p></article>
<article><h3>Starting helps a little</h3><p>With two equally strong balanced players, the one who starts wins ${percent(equal.share)} of the games. An extra turn at the end may be the main reason.</p></article>
<p><a href="results/">See the results in detail</a></p></section>`);
}

const LEVELS = [0.3, 0.45, 0.55, 0.7];
/** Which of the five steps from worse to better a win share belongs to, 1 to 5. */
export const level = (share: number) => 1 + LEVELS.filter((l) => share >= l).length;

function matrix(names: readonly string[], win: typeof duel): string {
  const cell = (a: string, b: string) => {
    if (a === b) return `<td class="self"></td>`;
    const { share, low, high } = win(a, b);
    return `<td class="level-${level(share)}" title="${title(a)} against ${b}: ${percent(share, 1)}, 95% interval ${range(low, high)}">${percent(share)}</td>`;
  };
  return `<div class="scroll"><table class="matrix"><caption>Share of games the player on the left wins against the player on top. A tie counts as half a win.</caption>
<thead><tr><td></td>${names.map((b) => `<th scope="col">${title(b)}</th>`).join("")}</tr></thead>
<tbody>${names.map((a) => `<tr><th scope="row">${title(a)}</th>${names.map((b) => cell(a, b)).join("")}</tr>`).join("")}</tbody></table></div>`;
}

function pairings(pairs: typeof tournament.pairs): string {
  const rows = pairs.map(({ a, b }) => (winShare(a, b, pairs).share >= 0.5 ? [a, b] : [b, a]) as [string, string]).map(([a, b]) => ({ a, b, ...winShare(a, b, pairs) })).sort((x, y) => y.share - x.share);
  return `<details><summary>All pairings with uncertainty</summary><div class="scroll"><table><thead><tr><th scope="col">Pairing</th><th scope="col">Win share</th><th scope="col">95% interval</th></tr></thead><tbody>${rows.map((p) => `<tr><th scope="row">${title(p.a)} against ${p.b}</th><td>${percent(p.share, 1)}</td><td>${range(p.low, p.high)}</td></tr>`).join("")}</tbody></table></div></details>`;
}
const people = (names: readonly string[]) => `<dl class="players">${names.map((a) => `<div><dt>${title(a)}</dt><dd>${IDEAS[a]}</dd></div>`).join("")}</dl>`;
const EQUAL = `<p class="note"><svg class="key" viewBox="0 0 16 16" aria-hidden="true"><line class="equal" x1="0" x2="16" y1="8" y2="8"/></svg> Equal share. Point at a row to see its 95% interval.</p>`;

const TILES = 71;
/** Turns of a seat when no tile is discarded. */
export const turnsOf = (seat: number, players: number) => Math.ceil((TILES - seat) / players);

/** One panel per number of players. The dashed line is an equal share. Marks have the color of the seat on the board. A hollow mark is a seat with one turn fewer than the first. */
function seatChart(): string {
  const rows = seats.filter((r) => r.agent === "balanced"), top = 0.6, height = 190, y = (v: number) => 24 + height * (1 - v / top);
  return `<div class="panels">${rows.map(({ players, seats }) => {
    const step = 54, left = 44, width = left + players * step, x = (i: number) => left + step * (i + 0.5);
    const grid = [0, 0.2, 0.4, 0.6].map((v) => `<line class="grid" x1="${left}" x2="${width}" y1="${y(v)}" y2="${y(v)}"/><text x="${left - 8}" y="${y(v) + 5}" text-anchor="end">${percent(v)}</text>`).join("");
    const marks = seats.map((s, i) => {
      const fewer = turnsOf(i, players) < turnsOf(0, players);
      return `<g><title>Seat ${i + 1}, ${PLAYERS[i]!.name.toLowerCase()}: ${percent(s.share, 1)}, 95% interval ${range(s.low, s.high)}</title><rect x="${x(i) - step / 2}" y="24" width="${step}" height="${height}" fill="transparent"/><line class="spread" x1="${x(i)}" x2="${x(i)}" y1="${y(s.low)}" y2="${y(s.high)}"/><circle class="seat" cx="${x(i)}" cy="${y(s.share)}" r="7" fill="${PLAYERS[i]!.color}"/>${fewer ? `<circle class="hole" cx="${x(i)}" cy="${y(s.share)}" r="3"/>` : ""}<text class="value" x="${x(i)}" y="${y(s.share) - 14}" text-anchor="middle">${percent(s.share)}</text><text x="${x(i)}" y="${height + 44}" text-anchor="middle">${i + 1}</text><text x="${x(i)}" y="${height + 64}" text-anchor="middle">${turnsOf(i, players)}</text></g>`;
    }).join("");
    return `<figure><figcaption>${players} players</figcaption><svg viewBox="0 0 ${width} ${height + 72}" width="${width}" height="${height + 72}" role="img" aria-label="Win share by seat with ${players} players: ${seats.map((s) => percent(s.share)).join(", ")}">${grid}<line class="equal" x1="${left}" x2="${width}" y1="${y(1 / players)}" y2="${y(1 / players)}"/>${marks}<text x="${left - 8}" y="${height + 44}" text-anchor="end">Seat</text><text x="${left - 8}" y="${height + 64}" text-anchor="end">Turns</text></svg></figure>`;
  }).join("")}</div>`;
}

export function resultsPage(): string {
  const seatTable = seats.map((r) => `<tr><th scope="row">${title(r.agent)}</th><td>${r.players}</td><td>${r.seats.map((s) => percent(s.share, 1)).join(", ")}</td><td>${range(r.seats[0]!.low, r.seats[0]!.high)}</td></tr>`).join("");
  const last = seats.find((r) => r.agent === "balanced" && r.players === 5)!.seats;
  return page("../", "Results", "Results, Carcassonne Research Lab", "What thinking ahead is worth in Carcassonne, which strategies beat which with 2 to 5 players, and whether moving first helps.", `
<h1>Results</h1>
<p class="lead">${count(games)} games between computer players. ${count(thinkingGames)} of them include players that think ahead. In the rest, everyone looks only at the current turn.</p>
<section><h2>What is thinking ahead worth?</h2>
<p>The expert wins ${percent(duel("expert", "instinct").share)} of its games against instinct, which shares its judgment but not its foresight. To see what else matters, three more players think ahead but each lack one idea.</p>
${people(["master", ...thinkers])}
${matrix(thinkers, duel)}
<p class="note">Two players, ${count(duels.decks)} shuffled decks. Balanced is the best of the simple players below.</p>
<ul><li><b>Ignoring the opponent costs games, not points.</b> The loner scores ${duels.points.loner.toFixed(0)} points on average, more than anyone else here, but wins only ${percent(duel("loner", "expert").share)} against the expert.</li>
<li><b>Guessing the future matters little if you can look ahead.</b> The realist still wins ${percent(duel("realist", "expert").share)} against the expert.</li>
<li><b>More thinking helps.</b> The master beats the expert in ${percent(duel("master", "expert").share)} of their games.</li></ul>
<p><a href="../replay/?game=master-expert">Watch the master play the expert</a> or <a href="../replay/?play">play against them yourself</a></p>
${pairings(duels.pairs)}</section>
<section><h2>With three to five players</h2>
<p>The expert stays ahead at every table size. The players that ignore opponents or meeples come closer to it as the table grows: holding back one opponent also helps the others, and with fewer turns each, there is less time to run out of meeples.</p>
${sizeChart(tables.experts)}
${EQUAL}
<p>Watch a game with <a href="../replay/?game=experts-3">three</a>, <a href="../replay/?game=experts-4">four</a> or <a href="../replay/?game=experts-5">five</a> of them</p></section>
<section><h2>Simple strategies</h2>
<p>These players look only at the current turn. Greedy just takes points. Blocker, builder and saver each add one idea to that, which shows what the idea is worth, and balanced combines all three.</p>
${people(strategies)}</section>
<section><h2>Which simple strategies win with two players?</h2>
<p>Balanced beats every other simple player clearly. Blocking and building are each worth far more than saving meeples, at least with the settings I chose.</p>
${matrix(strategies, winShare)}
<p class="note">${count(tournament.decks)} shuffled decks, ${count(tournament.games)} games. Both players start once with every deck, so luck with the tiles is shared. Every player here also won more than ${percent(Math.floor(1000 * Math.min(...strategies.map((a) => winShare(a, "random").low))) / 1000, 1)} of its games against random play.</p>
${pairings(tournament.pairs)}</section>
<section><h2>The best simple strategy changes with the table</h2>
<p>Balanced is the best with two or three players and among the worst with five. It values a saved meeple just as much at every table size, but with five players there are only about 14 turns to use one. That is the likely reason, not a tested one.</p>
${sizeChart(tables.simple)}
${EQUAL}
<p class="note">${tables.simple.map((s) => `${count(s.games)} games with ${s.players} players`).join(", ")}.</p></section>
<section><h2>Points can mislead</h2>
<p>The blocker and the greedy player collect about the same number of points, but the blocker wins ${percent(winShare("blocker", "greedy").share)} of their games. The builder scores ${(tournament.points.builder - tournament.points.blocker).toFixed(1)} points more than the blocker, and still loses to it slightly more often than not.</p>
<div class="scroll"><table><caption>Average points per game against the other four, two players</caption><thead><tr>${strategies.map((a) => `<th scope="col">${title(a)}</th>`).join("")}</tr></thead><tbody><tr>${strategies.map((a) => `<td>${tournament.points[a as keyof typeof tournament.points].toFixed(1)}</td>`).join("")}</tr></tbody></table></div></section>
<section><h2>Does moving first help?</h2>
<p>With two balanced players, the first wins ${percent(firstSeat("balanced", 2).share, 1)} of the games. With more players, the number of turns seems to matter more than who starts: the 71 tiles rarely divide evenly, so some seats get one turn fewer.</p>
${seatChart()}
<p class="note"><svg class="key" viewBox="0 0 16 16" aria-hidden="true"><circle class="seat plain" cx="8" cy="8" r="7"/></svg> As many turns as the first seat <svg class="key" viewBox="0 0 16 16" aria-hidden="true"><circle class="seat plain" cx="8" cy="8" r="7"/><circle class="hole" cx="8" cy="8" r="3"/></svg> One turn fewer <svg class="key" viewBox="0 0 16 16" aria-hidden="true"><line class="equal" x1="0" x2="16" y1="8" y2="8"/></svg> Equal share. Each seat has its meeple color from the replays.</p>
<p>Turns do not explain everything. With five players, the last seat wins ${percent(last[4]!.share)} and the second only ${percent(last[1]!.share)}, with equally many turns. I noticed this pattern after seeing the results, so it still needs a test of its own.</p>
<details><summary>All seats and players</summary><div class="scroll"><table><thead><tr><th scope="col">Player</th><th scope="col">Players</th><th scope="col">Win share by seat</th><th scope="col">95% interval, first seat</th></tr></thead><tbody>${seatTable}</tbody></table></div></details></section>
<section><h2>How far to trust this</h2><ul>
<li>The rules exist twice, written separately. Both versions agreed on every turn and score of 10,000 random games.</li>
<li>I wrote down the questions, tests and predictions before running these games. Some predictions were wrong, and the reports say which.</li>
<li>I chose the simple players' settings by judgment, so saving meeples could be worth more with other settings. The players that think ahead were tuned on separate games. The three that lack one idea were not tuned again without it.</li>
<li>How well a player does depends on who else sits at the table.</li>
<li>I have not measured how strong these players are against people. The master beats me, the creator of this project, easily. I have not played the expert yet, and nobody else has tested either of them. <a href="../replay/?play">Try it yourself</a>.</li></ul>
<p><a href="${REPOSITORY}/blob/main/docs/findings-1.md">The first report</a> covers the simple players and the seats, <a href="${REPOSITORY}/blob/main/docs/findings-2.md">the second</a> thinking ahead and bigger tables. Both have every table and test.</p></section>`);
}
