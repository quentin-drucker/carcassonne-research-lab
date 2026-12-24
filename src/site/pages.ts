// The reading pages of the site as HTML. Every measured number comes from data/site/first-results.json.
import results from "../../data/site/first-results.json" with { type: "json" };
import { THEMES, cssVariables } from "../design/tokens.ts";

const { tournament, seats } = results;
const REPOSITORY = "https://github.com/quentin-drucker/carcassonne-research-lab";

const title = (name: string) => name[0]!.toUpperCase() + name.slice(1);
const percent = (share: number, digits = 0) => `${(100 * share).toFixed(digits)}%`;
/** Rounded outward, so that 99.98% is not shown as certain. */
const range = (low: number, high: number) => `${(Math.floor(1000 * low) / 10).toFixed(1)}% to ${(Math.ceil(1000 * high) / 10).toFixed(1)}%`;
const count = (n: number) => n.toLocaleString("en-US");

/** How often `a` beats `b`. */
export function winShare(a: string, b: string): { share: number; low: number; high: number } {
  const same = tournament.pairs.find((p) => p.a === a && p.b === b);
  if (same) return same;
  const other = tournament.pairs.find((p) => p.a === b && p.b === a)!;
  return { share: 1 - other.share, low: 1 - other.high, high: 1 - other.low };
}
const firstSeat = (agent: string, players: number) => seats.find((r) => r.agent === agent && r.players === players)!.seats[0]!;
const strategies = tournament.agents.filter((a) => a !== "random");
const games = tournament.games + seats.reduce((n, r) => n + r.games, 0);

const IDEAS: Record<string, string> = {
  balanced: "Greedy with all three additions below, for itself and against its opponent",
  blocker: "Greedy, but it also counts its opponent's points against itself",
  builder: "Greedy, but it also values what its unfinished cities and monasteries may still bring",
  saver: "Greedy, but it also values every meeple it still has in hand",
  greedy: "Takes the move with the most points right now",
};

function page(root: string, current: string, heading: string, description: string, body: string): string {
  const link = (path: string, name: string) => `<a href="${root}${path}"${name === current ? ' aria-current="page"' : ""}>${name}</a>`;
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${heading}</title><meta name="description" content="${description}">
<link rel="stylesheet" href="${root}site.css"><style>:root{${cssVariables(THEMES.reading)}}</style>
<header><a class="home" href="${root}">Carcassonne Research Lab</a><nav aria-label="Site">${link("", "Overview")}${link("replay/", "Replay")}${link("replay/?play", "Play")}${link("results/", "Results")}</nav></header>
<main>${body}</main>
<footer><p>An independent, unofficial research project by Quentin Drucker. It is not affiliated with or endorsed by the game's designer or publishers. All artwork here is original.</p><p><a href="${REPOSITORY}">Code, data and methods on GitHub</a></p></footer>
</html>
`;
}

export function overview(): string {
  const equal = firstSeat("balanced", 2);
  return page("", "Overview", "Carcassonne Research Lab", "What makes a strategy win at Carcassonne? Answers from simulated games, on a 3D miniature board.", `
<div class="opening"><h1>What makes a strategy win at Carcassonne?</h1>
<p>I let simple computer players meet in ${count(games)} simulated games. Each follows a clear idea, so the results show what that idea is worth.</p></div>
<a class="board" href="replay/?game=balanced-blocker"><img src="board.jpg" width="1600" height="940" alt="A finished game as a miniature landscape on an oak table: walled cities, roads, fields and the meeples of two players"><span>Watch this game</span></a>
<section class="findings"><h2>First findings</h2>
<article><h3>Combining ideas beats any single one</h3><p>A player that collects points, invests, saves meeples and blocks at the same time won ${percent(Math.min(...strategies.slice(1).map((b) => winShare("balanced", b).share)))} to ${percent(Math.max(...strategies.slice(1).map((b) => winShare("balanced", b).share)))} of its games against each player that has only one or none of the last three.</p></article>
<article><h3>Points are not the same as wins</h3><p>The blocker scores about as many points as the greedy player, ${tournament.points.blocker.toFixed(1)} and ${tournament.points.greedy.toFixed(1)} on average. Yet it wins ${percent(winShare("blocker", "greedy").share)} of their games, because it holds its opponent back.</p></article>
<article><h3>Starting helps a little</h3><p>With two equally strong balanced players, the one who starts wins ${percent(equal.share)} of the games. An extra turn at the end may be the main reason.</p></article>
<p><a href="results/">See the results in detail</a></p></section>`);
}

const LEVELS = [0.3, 0.45, 0.55, 0.7];
/** Which of the five steps from worse to better a win share belongs to, 1 to 5. */
export const level = (share: number) => 1 + LEVELS.filter((l) => share >= l).length;

function matrix(): string {
  const cell = (a: string, b: string) => {
    if (a === b) return `<td class="self"></td>`;
    const { share, low, high } = winShare(a, b);
    return `<td class="level-${level(share)}" title="${title(a)} against ${b}: ${percent(share, 1)}, 95% interval ${range(low, high)}">${percent(share)}</td>`;
  };
  return `<div class="scroll"><table class="matrix"><caption>Share of games the player on the left wins against the player on top. A tie counts as half a win.</caption>
<thead><tr><td></td>${strategies.map((b) => `<th scope="col">${title(b)}</th>`).join("")}</tr></thead>
<tbody>${strategies.map((a) => `<tr><th scope="row">${title(a)}</th>${strategies.map((b) => cell(a, b)).join("")}</tr>`).join("")}</tbody></table></div>`;
}

const pairings = () => tournament.pairs.map(({ a, b }) => (winShare(a, b).share >= 0.5 ? [a, b] : [b, a]) as [string, string]).map(([a, b]) => ({ a, b, ...winShare(a, b) })).sort((x, y) => y.share - x.share);

const TILES = 71;
/** Turns of a seat when no tile is discarded. */
export const turnsOf = (seat: number, players: number) => Math.ceil((TILES - seat) / players);

/** One panel per number of players. The dashed line is an equal share. A hollow mark is a seat with one turn fewer than the first. */
function seatChart(): string {
  const rows = seats.filter((r) => r.agent === "balanced"), top = 0.6, height = 190, y = (v: number) => 24 + height * (1 - v / top);
  return `<div class="panels">${rows.map(({ players, seats }) => {
    const step = 54, left = 44, width = left + players * step, x = (i: number) => left + step * (i + 0.5);
    const grid = [0, 0.2, 0.4, 0.6].map((v) => `<line class="grid" x1="${left}" x2="${width}" y1="${y(v)}" y2="${y(v)}"/><text x="${left - 8}" y="${y(v) + 5}" text-anchor="end">${percent(v)}</text>`).join("");
    const marks = seats.map((s, i) => {
      const fewer = turnsOf(i, players) < turnsOf(0, players);
      return `<g><title>Seat ${i + 1}: ${percent(s.share, 1)}, 95% interval ${range(s.low, s.high)}</title><rect x="${x(i) - step / 2}" y="24" width="${step}" height="${height}" fill="transparent"/><line class="spread" x1="${x(i)}" x2="${x(i)}" y1="${y(s.low)}" y2="${y(s.high)}"/><circle class="${fewer ? "fewer" : "more"}" cx="${x(i)}" cy="${y(s.share)}" r="6"/><text class="value" x="${x(i)}" y="${y(s.share) - 13}" text-anchor="middle">${percent(s.share)}</text><text x="${x(i)}" y="${height + 44}" text-anchor="middle">${i + 1}</text><text x="${x(i)}" y="${height + 64}" text-anchor="middle">${turnsOf(i, players)}</text></g>`;
    }).join("");
    return `<figure><figcaption>${players} players</figcaption><svg viewBox="0 0 ${width} ${height + 72}" width="${width}" height="${height + 72}" role="img" aria-label="Win share by seat with ${players} players: ${seats.map((s) => percent(s.share)).join(", ")}">${grid}<line class="equal" x1="${left}" x2="${width}" y1="${y(1 / players)}" y2="${y(1 / players)}"/>${marks}<text x="${left - 8}" y="${height + 44}" text-anchor="end">Seat</text><text x="${left - 8}" y="${height + 64}" text-anchor="end">Turns</text></svg></figure>`;
  }).join("")}</div>`;
}

export function resultsPage(): string {
  const seatTable = seats.map((r) => `<tr><th scope="row">${title(r.agent)}</th><td>${r.players}</td><td>${r.seats.map((s) => percent(s.share, 1)).join(", ")}</td><td>${range(r.seats[0]!.low, r.seats[0]!.high)}</td></tr>`).join("");
  const last = seats.find((r) => r.agent === "balanced" && r.players === 5)!.seats;
  return page("../", "Results", "Results, Carcassonne Research Lab", "Which strategies beat which in Carcassonne, and whether moving first helps.", `
<h1>Results</h1>
<p class="lead">${count(games)} games between simple computer players. They look only one turn ahead, so these results describe these players, not perfect play.</p>
<section><h2>The players</h2><dl class="players">${strategies.map((a) => `<div><dt>${title(a)}</dt><dd>${IDEAS[a]}</dd></div>`).join("")}</dl></section>
<section><h2>Which strategies win?</h2>
<p>Balanced beats every other player clearly. Blocking and building are each worth far more than saving meeples, at least with the settings I chose.</p>
${matrix()}
<p class="note">${count(tournament.decks)} shuffled decks, ${count(tournament.games)} games. Both players start once with every deck, so luck with the tiles is shared. Every player here also won more than ${percent(Math.floor(1000 * Math.min(...strategies.map((a) => winShare(a, "random").low))) / 1000, 1)} of its games against random play.</p>
<p><a href="../replay/?game=balanced-blocker">Watch balanced beat the blocker</a></p>
<details><summary>All pairings with uncertainty</summary><div class="scroll"><table><thead><tr><th scope="col">Pairing</th><th scope="col">Win share</th><th scope="col">95% interval</th></tr></thead><tbody>${pairings().map((p) => `<tr><th scope="row">${title(p.a)} against ${p.b}</th><td>${percent(p.share, 1)}</td><td>${range(p.low, p.high)}</td></tr>`).join("")}</tbody></table></div></details></section>
<section><h2>Points can mislead</h2>
<p>The blocker and the greedy player collect about the same number of points, but the blocker wins ${percent(winShare("blocker", "greedy").share)} of their games. The builder scores ${(tournament.points.builder - tournament.points.blocker).toFixed(1)} points more than the blocker, and still loses to it slightly more often than not.</p>
<div class="scroll"><table><caption>Average points per game against the other four</caption><thead><tr>${strategies.map((a) => `<th scope="col">${title(a)}</th>`).join("")}</tr></thead><tbody><tr>${strategies.map((a) => `<td>${tournament.points[a as keyof typeof tournament.points].toFixed(1)}</td>`).join("")}</tr></tbody></table></div></section>
<section><h2>Does moving first help?</h2>
<p>With two balanced players, the first wins ${percent(firstSeat("balanced", 2).share, 1)} of the games. With more players, the number of turns seems to matter more than who starts: the 71 tiles rarely divide evenly, so some seats get one turn fewer.</p>
${seatChart()}
<p class="note"><svg class="key" viewBox="0 0 16 16" aria-hidden="true"><circle class="more" cx="8" cy="8" r="6"/></svg> As many turns as the first seat <svg class="key" viewBox="0 0 16 16" aria-hidden="true"><circle class="fewer" cx="8" cy="8" r="6"/></svg> One turn fewer <svg class="key" viewBox="0 0 16 16" aria-hidden="true"><line class="equal" x1="0" x2="16" y1="8" y2="8"/></svg> Equal share</p>
<p>Turns do not explain everything. With five players, the last seat wins ${percent(last[4]!.share)} and the second only ${percent(last[1]!.share)}, with equally many turns. I noticed this pattern after seeing the results, so it still needs a test of its own.</p>
<details><summary>All seats and players</summary><div class="scroll"><table><thead><tr><th scope="col">Player</th><th scope="col">Players</th><th scope="col">Win share by seat</th><th scope="col">95% interval, first seat</th></tr></thead><tbody>${seatTable}</tbody></table></div></details></section>
<section><h2>How far to trust this</h2><ul>
<li>The rules exist twice, written separately. Both versions agreed on every turn and score of 10,000 random games.</li>
<li>I wrote down the questions, tests and predictions before running these games. Two of my predictions were wrong.</li>
<li>The players' settings were chosen by judgment. Saving meeples could be worth more with other settings.</li>
<li>The strategies met only in games for two. The games for three to five players had balanced players in every seat.</li></ul>
<p><a href="${REPOSITORY}/blob/main/docs/findings-1.md">Read the full report, with every table and test</a></p></section>`);
}
