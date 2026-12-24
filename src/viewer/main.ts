// The replay page. ?game=NAME&turn=N opens a recorded game from data/replays at a turn, and ?board=diorama|all shows a fixed board.
// ?play is a live game with a seat for you.
// With ?picture=default|close|top|low it draws one frame and sends it to scripts/view.ts.
import * as THREE from "three/webgpu";
import { EMBLEMS, ICONS } from "../design/icons.ts";
import { MOTION, PLAYERS, TABLE, TABLES, THEMES, type TableKind, cssVariables } from "../design/tokens.ts";
import type { Move } from "../agents/agent.ts";
import { NO_MEEPLE } from "../engine/game.ts";
import { xOf, yOf } from "../engine/board.ts";
import { type Rotation, TILES, segments } from "../engine/tiles.ts";
import { Rig } from "./camera.ts";
import { ALL_TILES, DIORAMA } from "./diorama.ts";
import { FIRST_GAME, REPLAYS } from "./games.ts";
import { tilePicture } from "./ground.ts";
import { TILE } from "./layout.ts";
import { type Feature, type Played, featureOf, gameAt, lastStep, meeplesOf, placedTiles } from "./replay.ts";
import { buildBoard, createRenderer, direction } from "./scene.ts";
import { type Saved, type Spot, Table, restore } from "./table.ts";

const query = new URLSearchParams(location.search), picture = query.get("picture");
const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const send = (data: object) => fetch("/result", { method: "POST", body: JSON.stringify(data) });
addEventListener("unhandledrejection", (e) => {
  if (picture) void send({ error: String(e.reason?.stack ?? e.reason) });
  else if ($("#wait")) $("#wait").textContent = "The board could not be loaded. Reload the page to try again.";
});

const fixed = { diorama: DIORAMA, all: ALL_TILES }[query.get("board") ?? ""];
document.documentElement.style.cssText = cssVariables(THEMES.analysis);
document.body.classList.toggle("bare", Boolean(picture || fixed));
document.body.classList.toggle("live", query.has("play"));

/** From strongest to weakest, with what to expect. */
const OPPONENTS: Record<string, string> = { master: "Thinks ahead, longest", expert: "Thinks ahead", instinct: "Good judgment, one turn", balanced: "Simple, all-round", blocker: "Simple, holds you back", builder: "Simple, builds big", greedy: "Takes points now", random: "Plays anything" };
const SAVED = "carcassonne-live-game";
const live = !fixed && query.has("play");
let table = live ? restore(localStorage.getItem(SAVED)) : null;
let record: Played | null = fixed ? null : live ? (table?.record ?? { agents: [], turns: [] }) : await (await fetch(new URL(`../../data/replays/${encodeURIComponent(query.get("game") ?? FIRST_GAME)}.json`, import.meta.url))).json();
let tiles = fixed ? fixed.tiles : placedTiles(record!);
/** The last step to go to. Final scoring only exists once a live game is over. */
const end = () => !record ? 0 : !live ? lastStep(record) : table && table.tile === null ? lastStep(record) : record.turns.length;

const asked = query.get("table") ?? "", wood = Object.hasOwn(TABLES, asked) ? (asked as TableKind) : TABLE;
const renderer = await createRenderer({ powerPreference: query.get("gpu") === "low-power" ? "low-power" : "high-performance" });
const view = $("#view"), canvas = renderer.domElement;
view.prepend(canvas);
canvas.tabIndex = 0; canvas.setAttribute("role", "application");
canvas.setAttribute("aria-label", "3D board. Arrow keys choose a tile, Enter goes through its features, plus and minus zoom, Q and E turn the board, Escape clears the choice.");
const started = performance.now(), // shortcut: a live board may reach 10 tiles from the start before it hangs over the table, enlarge the table if that happens in practice.
  ROOMY = { x: -10.5 * TILE, z: -10.5 * TILE, width: 21 * TILE, depth: 21 * TILE }, board = await buildBoard(tiles, 7, record ? { table: wood, ...(live && { area: ROOMY }) } : { color: THEMES.reading.page });

$("#wait").remove();

let stale = true;
const redraw = () => { stale = true; };
const render = () => { board.room?.follow(rig.camera); renderer.render(board.scene, rig.camera); };
const rig = new Rig(canvas, record ? 45 : 0, redraw);

// ---- The position on screen ----
let step = -1, scenery = query.get("scenery") !== "off", selected: { tile: number; segment: string } | null = null;
let game = record && record.agents.length ? gameAt(record, 0) : null;
let trial: { cell: number; rotation: Rotation; claim: number; spots: Spot[] } | null = null, thinker: Worker | null = null; // Your tile while you try it, and the computer player.
let drop: { start: number; length: number; quarters?: number } | null = null; // The newest tile falling into place, or turning by this many quarters.
const count = () => (game ? Math.min(step, record!.turns.length) + 1 : tiles.length);

function draw(): void {
  const shown = trial && step === end();
  board.show({ count: count() + (shown ? 1 : 0), meeples: record ? (game ? meeplesOf(game, tiles) : []) : fixed!.meeples, scenery, flat: rig.flat, spots: shown ? trial!.spots : [] });
  const turn = record?.turns[step - 1];
  if (shown) board.frame(tiles.length, PLAYERS[table!.seat]!.color); else board.frame(turn ? step : null, turn && PLAYERS[turn.player]!.color);
  choose(selected && selected.tile < count() ? selected : null);
  redraw();
}

/** Goes to a step. Only a single step forward drops the new tile onto the board. */
function goTo(next: number, animate = true, lands = animate): void {
  next = Math.max(0, Math.min(end(), Math.round(next)));
  if (next === step || !record || !game) return;
  const forward = next === step + 1 && next <= record.turns.length && lands && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (drop) { drop = null; board.arrive(1); }
  step = next; game = gameAt(record, step);
  draw(); if (live) offer();
  if (forward) { drop = { start: performance.now(), length: Math.min(MOTION.arrival, 700 / speed()) }; board.arrive(0); }
  if (rig.following) rig.fit(inView(), animate ? MOTION.tile : 0);
  if (!picture) report();
}

// ---- Text and controls ----
const icon = (path: string, filled = false) => `<svg viewBox="0 0 24 24" aria-hidden="true" class="${filled ? "filled" : ""}"><path d="${path}"/></svg>`;
const title = (name: string) => name[0]!.toUpperCase() + name.slice(1);
const nameOf = (player: number) => title(record!.agents[player]!.name);
const win = (winners: number[]) => winners.length > 1 ? `${winners.map(nameOf).join(" and ")} share the win` : `${nameOf(winners[0]!)} ${table?.saved.seats[winners[0]!] === null ? "win" : "wins"}`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const badge = (player: number) => `<span class="badge" style="color:${PLAYERS[player]!.color}">${icon(EMBLEMS[PLAYERS[player]!.emblem], true)}</span>`;

function report(): void {
  const { scores, supply } = game!, before = step ? gameAt(record!, step - 1).scores : scores, turn = record!.turns[step - 1];
  $("#scores").innerHTML = record!.agents.map((_, p) => `<li ${turn?.player === p ? 'class="moved"' : ""}>${badge(p)}<span class="name">${nameOf(p)}</span><strong>${scores[p]}</strong>
    <span class="supply" style="color:${PLAYERS[p]!.color}" role="img" aria-label="${plural(supply[p]!, "meeple")} left">${Array.from({ length: 7 }, (_, i) => `<i class="${i < supply[p]! ? "" : "used"}">${icon(ICONS.meeple, true)}</i>`).join("")}</span></li>`).join("");
  const gained = scores.map((s, p) => [p, s - before[p]!] as const).filter(([, points]) => points > 0);
  const points = gained.length ? `<ul class="gains">${gained.map(([p, n]) => `<li>${badge(p)}${nameOf(p)} <strong>+${n}</strong></li>`).join("")}</ul>` : "";
  const best = Math.max(...scores), winners = scores.flatMap((s, p) => (s === best ? [p] : []));
  const where = { c: "a city", r: "a road", f: "a field", m: "a monastery" }[turn?.meeple?.[0] ?? ""];
  $("#move").innerHTML = !step ? "<p>The starting tile is on the board.</p>"
    : !turn ? `<p>${win(winners)}, ${[...scores].sort((a, b) => b - a).join(" to ")}. Final scoring counted unfinished features and fields.</p>${points}`
    : `<p>${turn.discarded.length ? `${plural(turn.discarded.length, "tile")} fit nowhere and left the game. ` : ""}${nameOf(turn.player)} placed a tile${where ? ` and put a meeple on ${where}` : ""}.</p>${points}`;
  const label = !step ? "Start" : turn ? `Turn ${step}${live && table!.tile !== null ? "" : ` of ${record!.turns.length}`}` : "Final score";
  $("#turn").textContent = label;
  const last = end(), line = $<HTMLInputElement>("#line"); line.max = String(last); line.value = String(step); line.setAttribute("aria-valuetext", label); line.style.setProperty("--done", `${last ? (100 * step) / last : 0}%`);
  $<HTMLButtonElement>("#back").disabled = step === 0; $<HTMLButtonElement>("#forward").disabled = step === last;
  if (live) return;
  const address = new URL(location.href); address.searchParams.set("turn", String(step)); history.replaceState(null, "", address);
}

function describe(f: Feature): string {
  const held = f.meeples.flatMap((n, p) => (n ? [`<li>${badge(p)}${nameOf(p)} <strong>${plural(n, "meeple")}</strong></li>`] : []));
  const facts = f.kind === "field" ? [`Touches ${f.completedCities === 1 ? "1 finished city" : `${f.completedCities} finished cities`}`]
    : f.kind === "monastery" ? [`${f.tiles} of 9 tiles in place`] : [plural(f.tiles, "tile"), ...(f.pennants ? [plural(f.pennants, "pennant")] : []), f.complete ? "finished" : "unfinished"];
  return `<h3>${icon(ICONS[f.kind])}${title(f.kind)}</h3><p>${facts.join(", ")}</p>${held.length ? `<ul class="gains">${held.join("")}</ul>` : "<p>No meeples on it</p>"}`;
}

function choose(place: typeof selected): void {
  selected = place;
  if (!game) return;
  const feature = place && featureOf(game, place.tile, place.segment);
  // In the color of the player who would score it, or pale if that is nobody or a tie.
  const most = Math.max(...(feature?.meeples ?? [0])), leaders = PLAYERS.filter((_, p) => most > 0 && feature?.meeples[p] === most);
  board.highlight(feature ? feature.parts : [], leaders.length === 1 ? leaders[0]!.color : THEMES.reading.panel);
  $("#feature").innerHTML = feature ? describe(feature) : "<p>Select a city, road, field or monastery on the board.</p>";
  redraw();
}

// ---- Playing ----
let playing = false, due = 0;
const speed = () => Number($<HTMLSelectElement>("#speed").value);
function play(on: boolean): void {
  if (on && step === end()) goTo(0);
  if (live) queueMicrotask(controls);
  playing = on; due = performance.now() + 400 / speed();
  const button = $("#play"); button.innerHTML = icon(on ? ICONS.pause : ICONS.play, !on); button.setAttribute("aria-label", on ? "Pause" : "Play");
  $("#move").setAttribute("aria-live", on ? "off" : "polite"); // Do not read every turn aloud during playback.
}
const byHand = (next: number) => { play(false); goTo(next); };

function frame(): void {
  const now = performance.now();
  rig.update(); // Before the next turn starts a new move, or a slow device would never finish one.
  if (playing && now >= due) { due = now + 1000 / speed(); goTo(step + 1); if (step === end()) play(false); }
  if (drop) {
    const { quarters } = drop, t = Math.min(1, (now - drop.start) / drop.length);
    if (t === 1) drop = null;
    if (quarters) board.turn(t, quarters); else board.arrive(t);
    redraw();
  }
  if (stale) { stale = false; render(); } // An unchanged picture costs nothing.
}

/** Larger windows are drawn a little softer, so a full board stays under 16.7 ms per frame on an integrated graphics chip. */
const MOST_PIXELS = 2.8e6;

function resize(): void {
  const [w, h] = picture ? [1600, 1000] : [view.clientWidth, view.clientHeight];
  if (!w || !h) return;
  renderer.setPixelRatio(picture ? Number(query.get("sharp") ?? 1) : Math.min(devicePixelRatio, 2, Math.sqrt(MOST_PIXELS / (w * h)))); renderer.setSize(w, h);
  rig.resize(w / h); redraw();
}

/** Moves the choice to the neighboring tile that lies most in this direction on screen. */
function walk(x: number, y: number): void {
  const from = tiles[selected?.tile ?? count() - 1]!, at = (tx: number, ty: number) => new THREE.Vector3(tx * TILE, 0, -ty * TILE).project(rig.camera), start = at(from.x, from.y);
  const ways = ([[0, 1], [1, 0], [0, -1], [-1, 0]] as const).map(([dx, dy]) => { const to = at(from.x + dx, from.y + dy).sub(start); return { dx, dy, value: ((to.x * x) + (to.y * y)) / Math.hypot(to.x, to.y) }; });
  const { dx, dy } = ways.sort((a, b) => b.value - a.value)[0]!, next = tiles.findIndex((t, i) => i < count() && t.x === from.x + dx && t.y === from.y + dy);
  selectTile(selected && next >= 0 ? next : tiles.indexOf(from), 0);
}
const placesOn = (tile: number) => game!.land.segmentsOf(tile).map((s) => game!.land.segmentName(s));
function selectTile(tile: number, place: number): void {
  const places = placesOn(tile);
  choose({ tile, segment: places[place % places.length]! }); rig.reveal(tiles[tile]!.x * TILE, -tiles[tile]!.y * TILE);
}

function listen(): void {
  for (const [id, path] of Object.entries({ back: ICONS.previous, forward: ICONS.next, fit: ICONS.frameBoard, above: ICONS.topView })) $(`#${id}`).innerHTML = icon(path);
  $("#back").onclick = () => byHand(step - 1); $("#forward").onclick = () => byHand(step + 1); $("#play").onclick = () => play(!playing);
  $("#line").oninput = (e) => byHand(Number((e.target as HTMLInputElement).value));
  $("#fit").onclick = () => rig.fit(inView()); $("#in").onclick = () => rig.zoom(1.4); $("#out").onclick = () => rig.zoom(1 / 1.4);
  $("#got-it").onclick = () => { closeTip(); canvas.focus(); };
  $("#above").onclick = () => { closeTip(); rig.setFlat(!rig.flat); $("#above").setAttribute("aria-pressed", String(rig.flat)); draw(); if (live) offer(); };
  $("#scenery").onclick = () => { scenery = !scenery; $("#scenery").setAttribute("aria-pressed", String(scenery)); draw(); };

  // A click selects, a drag moves the camera. A second finger always means moving.
  let down: { x: number; y: number } | null = null;
  canvas.addEventListener("pointerdown", (e) => { down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY } : null; });
  canvas.addEventListener("pointerup", (e) => {
    if (!down || !game || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    const box = canvas.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - box.x) / box.width) * 2 - 1, 1 - ((e.clientY - box.y) / box.height) * 2), rig.camera);
    const picked = live ? board.pickOffer(ray) : null;
    if (!picked) choose(board.pick(ray));
    else if ("segment" in picked) claim(picked.segment);
    else tryAt([...table!.places().keys()].find((c) => xOf(c) === picked.x && yOf(c) === picked.y)!);
  });

  document.addEventListener("keydown", (e) => {
    const on = e.target as HTMLElement;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (trial && /^r$/i.test(e.key)) { e.preventDefault(); if (!e.repeat) turnTile(); return; } // Also right after using the speed menu.
    if (on.matches("input, select")) return;
    const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (e.key === " " && !on.matches("button")) play(!playing);
    else if (e.key === "Escape") { closeTip(); choose(null); }
    else if (on === canvas && arrow) walk(arrow[0]!, arrow[1]!);
    else if (on === canvas && e.key === "Enter") { const tile = selected?.tile ?? count() - 1; selectTile(tile, selected ? placesOn(tile).indexOf(selected.segment) + 1 : 0); }
    else if (on === canvas && (e.key === "+" || e.key === "=")) rig.zoom(1.4);
    else if (on === canvas && e.key === "-") rig.zoom(1 / 1.4);
    else if (on === canvas && /^[qe]$/i.test(e.key)) rig.turn(/q/i.test(e.key) ? -30 : 30);
    else if (arrow?.[1] === 0) byHand(step + arrow[0]!);
    else if (e.key === "Home") byHand(0);
    else if (e.key === "End") byHand(end());
    else return;
    e.preventDefault();
  });
  new ResizeObserver(resize).observe(view);
}

// ---- A live game ----
const yourTurn = () => Boolean(table?.yours) && step === end();
const PLACES = { c: ["City", ICONS.city], r: ["Road", ICONS.road], f: ["Field", ICONS.field], m: ["Monastery", ICONS.monastery] } as const;

/** What the camera should show: the board, and on your turn every place you could choose. */
function inView() {
  const free = live && yourTurn() ? [...table!.places().keys()].map((c) => ({ tile: "", x: xOf(c), y: yOf(c), rotation: 0 as Rotation })) : [];
  return [...tiles.slice(0, count()), ...free];
}

/** Shows the free places and the meeple spots, or hides them when it is not your turn. */
function offer(): void {
  if (!yourTurn()) { board.offer([], [], null, PLAYERS[0]!.color); return; }
  const free = [...table!.places().keys()].filter((c) => c !== trial?.cell).map((c) => ({ x: xOf(c), y: yOf(c) }));
  board.offer(free, trial?.spots ?? [], trial?.claim ?? null, PLAYERS[table!.seat]!.color);
  redraw();
}

/** Lays your tile on a place to look at it. Nothing is played yet. */
function tryAt(cell: number, rotation: Rotation = table!.places().get(cell)![0]!): void {
  const { tile, spots } = table!.trial(cell, rotation);
  trial = { cell, rotation, claim: NO_MEEPLE, spots };
  if (drop) { drop = null; board.arrive(1); }
  choose(null); board.use([...tiles, tile]); draw(); offer(); controls(); rig.reveal(tile.x * TILE, -tile.y * TILE);
}

/** Turns the tile you are trying to the next way that fits. */
function turnTile(): void {
  const turns = trial && yourTurn() ? table!.places().get(trial.cell)! : [];
  if (turns.length < 2) return;
  const from = trial!.rotation, to = turns[(turns.indexOf(from) + 1) % turns.length]!;
  tryAt(trial!.cell, to);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  drop = { start: performance.now(), length: MOTION.tile / speed(), quarters: (to - from + 4) % 4 }; board.turn(0, drop.quarters!);
}

function claim(segment: number): void { trial!.claim = trial!.claim === segment ? NO_MEEPLE : segment; offer(); controls(); }

function playMove(move: Move, yours: boolean): void {
  const watching = step === end();
  table!.play(move); trial = null;
  tiles = placedTiles(record!); board.use(tiles);
  try { localStorage.setItem(SAVED, JSON.stringify(table!.saved)); } catch { /* Without storage the game only lasts until the page closes. */ }
  if (watching) goTo(step + 1, true, !yours); else { draw(); report(); }
  if (table!.tile === null && watching) setTimeout(() => goTo(end()), 1200);
  next();
}

/** Lets the computer play until it is your turn. */
function next(): void {
  controls(); offer();
  if (!table || table.tile === null || table.yours) return;
  const from = performance.now(), asked = table;
  thinker ??= new Worker(new URL("./thinker.ts", import.meta.url), { type: "module" });
  thinker.onmessage = (e: MessageEvent<Move>) => setTimeout(() => { if (table === asked) playMove(e.data, false); }, Math.max(0, 900 - (performance.now() - from))); // Slow enough to follow.
  thinker.onerror = () => { $("#yours").innerHTML = "<h2>The game stopped</h2><p>The computer player could not move. Reload the page to continue from here.</p>"; };
  thinker.postMessage(asked.saved);
}

const TIP = `carcassonne-tip-${live ? "play" : "replay"}`;
/** Points out the view button the first time someone opens a game to play, and the first time to watch. */
function showTip(): void {
  try { $("#tip").hidden = localStorage.getItem(TIP) !== null; } catch { /* Without storage it could never stay closed. */ }
}
function closeTip(): void {
  if ($("#tip").hidden) return;
  $("#tip").hidden = true;
  try { localStorage.setItem(TIP, "seen"); } catch { /* It returns next time. */ }
}

function start(saved: Saved): void {
  thinker?.terminate(); thinker = null; trial = null; play(false); choose(null);
  table = new Table(saved); record = table.record; tiles = placedTiles(record); board.use(tiles);
  step = -1; game = gameAt(record, 0); rig.following = true; goTo(0, false); next(); showTip();
}

/** The panel for your turn, for waiting, and for starting a game. */
function controls(): void {
  const panel = $("#yours"), focused = (document.activeElement as HTMLElement | null)?.dataset.key;
  panel.hidden = false; document.body.classList.toggle("empty", !table);
  if (!table || table.tile === null) { setup(panel, Boolean(table)); return; }
  if (!table.yours) { panel.innerHTML = `<h2>Now playing</h2><p>${badge(table.seat)} ${nameOf(table.seat)} is thinking.</p>`; return; }
  if (step !== end()) { panel.innerHTML = '<h2>Your turn</h2><p>You are looking at an earlier turn.</p><button data-key="now">Back to the game</button>'; panel.querySelector("button")!.onclick = () => byHand(end()); return; }
  const places = [...table.places()], turns = trial ? table.places().get(trial.cell)! : [], names = new Map<string, number>();
  const spot = (m: Spot) => { const kind = segmentAt(m.segment)[0] as keyof typeof PLACES, [name, path] = PLACES[kind], n = (names.get(name) ?? 0) + 1, many = trial!.spots.filter((s) => segmentAt(s.segment)[0] === kind).length > 1; names.set(name, n); return `<button data-key="s${m.segment}" data-spot="${m.segment}" aria-pressed="${trial!.claim === m.segment}">${icon(path)}${name}${many ? ` ${n}` : ""}</button>`; };
  panel.innerHTML = `<h2>Your turn, ${plural(table.tilesLeft, "tile")} left after this one</h2>
    <div class="hand"><p>${trial ? "Turn the tile, add a meeple if you like, then place it." : `Choose one of ${plural(places.length, "marked place")} on the board.`}</p></div>
    <div class="choices"><button data-key="next">${trial ? "Next place" : "First place"}</button><button data-key="turn" aria-keyshortcuts="R" ${turns.length < 2 ? "disabled" : ""}>Turn tile (R)</button></div>
    ${trial ? `<fieldset><legend>Meeple</legend><div class="choices"><button data-key="none" data-spot="${NO_MEEPLE}" aria-pressed="${trial.claim === NO_MEEPLE}">None</button>${trial.spots.map(spot).join("")}</div></fieldset><button class="main" data-key="place">Place tile</button>` : ""}
    <button class="quiet" data-key="quit">New game</button>`;
  panel.querySelector(".hand")!.prepend(tilePicture(TILES[table.tile]!.id, trial?.rotation ?? 0));
  const on = (key: string, act: () => void) => { const b = panel.querySelector<HTMLButtonElement>(`[data-key="${key}"]`); if (b) b.onclick = act; };
  on("next", () => tryAt(places[(places.findIndex(([c]) => c === trial?.cell) + 1) % places.length]![0]));
  on("turn", turnTile);
  on("place", () => { const { cell, rotation, claim: segment } = trial!; playMove({ cell, rotation, claim: segment }, true); });
  on("quit", () => setup(panel, true));
  for (const b of panel.querySelectorAll<HTMLButtonElement>("[data-spot]")) b.onclick = () => { trial!.claim = Number(b.dataset.spot); offer(); controls(); };
  if (focused) panel.querySelector<HTMLElement>(`[data-key="${focused}"]`)?.focus(); // The buttons were made anew.
}
/** The name of a segment on the tile being tried. */
const segmentAt = (segment: number) => segments(TILES[table!.tile!]!)[segment & 7]!;

function setup(panel: HTMLElement, again: boolean): void {
  const options = (list: [string, string][]) => list.map(([value, text]) => `<option value="${value}">${text}</option>`).join("");
  panel.innerHTML = `<h2>${again ? "New game" : "Play against the computer"}</h2>
    <label>Players<select id="players">${options([2, 3, 4, 5].map((n) => [String(n), `${n} players`]))}</select></label>
    <label>Opponents<select id="opponents">${options([...Object.entries(OPPONENTS).map(([n, what]): [string, string] => [n, `${title(n)}: ${what.toLowerCase()}`]), ["mix", "A mix, strongest first"]])}</select></label>
    <label>Your seat<select id="seat">${options([["first", "First"], ["last", "Last"], ["any", "Random"]])}</select></label>
    <button class="main">Start game</button>${again && table?.tile !== null ? '<button class="quiet">Keep playing</button>' : ""}
    <p>Playing at a real table? <a href="../follow/">Follow your game here</a>.</p>`;
  const value = (id: string) => $<HTMLSelectElement>(`#${id}`).value, [go, stay] = panel.querySelectorAll("button");
  go!.onclick = () => {
    const n = Number(value("players")), seat = { first: 0, last: n - 1, any: Math.floor(Math.random() * n) }[value("seat")]!;
    let k = 0;
    start({ seats: Array.from({ length: n }, (_, i) => i === seat ? null : value("opponents") === "mix" ? Object.keys(OPPONENTS)[k++]! : value("opponents")), seed: crypto.getRandomValues(new Uint32Array(1))[0]!, moves: [] });
  };
  if (stay) stay.onclick = controls;
}

if (live) document.title = "Play, Carcassonne Research Lab";
if (live) $("#title").textContent = "Play";
else if (record) {
  const names = record.agents.map((_, p) => nameOf(p)), heading = names.length === 2 ? names.join(" against ") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  document.title = `${heading}, Carcassonne Research Lab`; $("#title").textContent = heading;
  const list = $<HTMLSelectElement>("#game"); $("#games").hidden = false;
  list.innerHTML = REPLAYS.map((r) => `<option value="${r.name}">${r.players} players: ${r.label}</option>`).join("");
  list.value = query.get("game") ?? FIRST_GAME;
  list.onchange = () => { location.search = `?game=${list.value}`; };
}
resize();
const wanted = live ? end() : query.has("turn") ? Number(query.get("turn")) || 0 : picture ? tiles.length - 1 : 0;
for (const stop of query.get("via")?.split(",").map(Number) ?? []) goTo(stop, false); // For checking that the way to a turn does not matter.
if (picture === "top" || !(picture || fixed)) { rig.setFlat(true); $("#above").setAttribute("aria-pressed", "true"); } // Games open from above, where they are easiest to follow.
if (game) goTo(wanted, false); else { draw(); rig.fit(tiles, 0); }
if (picture === "low") { rig.controls.target.y = 8; rig.camera.position.copy(direction(Number(query.get("from") ?? -52), 4)).multiplyScalar(330).add(rig.controls.target); rig.controls.update(); }
if (query.has("arriving")) board.arrive(Number(query.get("arriving")));
if (picture === "close") { rig.controls.target.set(3.5, 0.5, -4.6); rig.camera.position.copy(direction(-58, 29)).multiplyScalar(46).add(rig.controls.target); rig.controls.update(); }
const chosen = query.get("select")?.split(".");
if (chosen) choose({ tile: Number(chosen[0]), segment: chosen[1]! });

if (picture) {
  const buildMs = performance.now() - started, times: number[] = [], timer = new THREE.GPUTimer(renderer);
  for (let i = 0; i < 60; i++) {
    await new Promise(requestAnimationFrame);
    timer.begin(); render(); void timer.end().then((r: { delta: number } | null) => r && times.push(r.delta));
  }
  await new Promise((r) => setTimeout(r, 200));
  render();
  await send({ image: canvas.toDataURL("image/png"), triangles: board.triangles(), buildMs, gpuMs: times.sort((a, b) => a - b)[times.length >> 1] });
} else {
  listen(); play(false); if (live) next();
  if (game) showTip();
  await renderer.setAnimationLoop(frame);
}
