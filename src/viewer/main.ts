// The replay page. ?game=NAME&turn=N opens a recorded game from data/replays at a turn, and ?board=diorama|all shows a fixed board.
// With ?picture=default|close|top|low it draws one frame and sends it to scripts/view.ts.
import * as THREE from "three/webgpu";
import { EMBLEMS, ICONS } from "../design/icons.ts";
import { MOTION, PLAYERS, TABLES, THEMES, type TableKind, cssVariables } from "../design/tokens.ts";
import type { GameRecord } from "../formats/record.ts";
import { Rig } from "./camera.ts";
import { ALL_TILES, DIORAMA } from "./diorama.ts";
import { TILE } from "./layout.ts";
import { type Feature, featureOf, gameAt, lastStep, meeplesOf, placedTiles } from "./replay.ts";
import { buildBoard, createRenderer, direction } from "./scene.ts";

const query = new URLSearchParams(location.search), picture = query.get("picture");
const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const send = (data: object) => fetch("/result", { method: "POST", body: JSON.stringify(data) });
if (picture) addEventListener("unhandledrejection", (e) => void send({ error: String(e.reason?.stack ?? e.reason) }));

const fixed = { diorama: DIORAMA, all: ALL_TILES }[query.get("board") ?? ""];
document.documentElement.style.cssText = cssVariables(THEMES.analysis);
document.body.classList.toggle("bare", Boolean(picture || fixed));

const record: GameRecord | null = fixed ? null : await (await fetch(new URL(`../../data/replays/${encodeURIComponent(query.get("game") ?? "balanced-blocker")}.json`, import.meta.url))).json();
const tiles = fixed ? fixed.tiles : placedTiles(record!), last = record ? lastStep(record) : 0;

const asked = query.get("table") ?? "", table = Object.hasOwn(TABLES, asked) ? (asked as TableKind) : "mahogany";
const renderer = await createRenderer({ powerPreference: query.get("gpu") === "low-power" ? "low-power" : "high-performance" });
const view = $("#view"), canvas = renderer.domElement;
view.prepend(canvas);
canvas.tabIndex = 0; canvas.setAttribute("role", "application");
canvas.setAttribute("aria-label", "3D board. Arrow keys choose a tile, Enter goes through its features, plus and minus zoom, Q and E turn the board, Escape clears the choice.");
const started = performance.now(), board = await buildBoard(tiles, 7, record ? { table } : { color: THEMES.reading.page });

let stale = true;
const redraw = () => { stale = true; };
const render = () => { board.room?.follow(rig.camera); renderer.render(board.scene, rig.camera); };
const rig = new Rig(canvas, record ? 45 : 0, redraw);

// ---- The position on screen ----
let step = -1, scenery = query.get("scenery") !== "off", selected: { tile: number; segment: string } | null = null;
let game = record ? gameAt(record, 0) : null;
let drop: { start: number; length: number } | null = null;
const count = () => (record ? Math.min(step, record.turns.length) + 1 : tiles.length);

function draw(): void {
  board.show({ count: count(), meeples: record ? meeplesOf(game!, tiles) : fixed!.meeples, scenery, flat: rig.flat });
  const turn = record?.turns[step - 1];
  board.frame(turn ? step : null, turn && PLAYERS[turn.player]!.color);
  choose(selected && selected.tile < count() ? selected : null);
  redraw();
}

/** Goes to a step. Only a single step forward drops the new tile onto the board. */
function goTo(next: number, animate = true): void {
  next = Math.max(0, Math.min(last, Math.round(next)));
  if (next === step || !record) return;
  const forward = next === step + 1 && next <= record.turns.length && animate && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (drop) { drop = null; board.arrive(1); }
  step = next; game = gameAt(record, step);
  draw();
  if (forward) { drop = { start: performance.now(), length: Math.min(MOTION.arrival, 700 / speed()) }; board.arrive(0); }
  if (rig.following) rig.fit(tiles.slice(0, count()), animate ? MOTION.tile : 0);
  if (!picture) report();
}

// ---- Text and controls ----
const icon = (path: string, filled = false) => `<svg viewBox="0 0 24 24" aria-hidden="true" class="${filled ? "filled" : ""}"><path d="${path}"/></svg>`;
const title = (name: string) => name[0]!.toUpperCase() + name.slice(1);
const nameOf = (player: number) => title(record!.agents[player]!.name);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const badge = (player: number) => `<span class="badge" style="color:${PLAYERS[player]!.color}">${icon(EMBLEMS[PLAYERS[player]!.emblem], true)}</span>`;

function report(): void {
  const { scores, supply } = game!, before = step ? gameAt(record!, step - 1).scores : scores, turn = record!.turns[step - 1];
  $("#scores").innerHTML = record!.agents.map((_, p) => `<li ${turn?.player === p ? 'class="moved"' : ""}>${badge(p)}<span class="name">${nameOf(p)}</span><strong>${scores[p]}</strong>
    <span class="supply" role="img" aria-label="${plural(supply[p]!, "meeple")} left">${Array.from({ length: 7 }, (_, i) => `<i class="${i < supply[p]! ? "" : "used"}">${icon(ICONS.meeple, true)}</i>`).join("")}</span></li>`).join("");
  const gained = scores.map((s, p) => [p, s - before[p]!] as const).filter(([, points]) => points > 0);
  const points = gained.length ? `<ul class="gains">${gained.map(([p, n]) => `<li>${badge(p)}${nameOf(p)} <strong>+${n}</strong></li>`).join("")}</ul>` : "";
  const best = Math.max(...scores), winners = scores.flatMap((s, p) => (s === best ? [nameOf(p)] : []));
  const where = { c: "a city", r: "a road", f: "a field", m: "a monastery" }[turn?.meeple?.[0] ?? ""];
  $("#move").innerHTML = !step ? "<p>The starting tile is on the board.</p>"
    : !turn ? `<p>${winners.length > 1 ? `${winners.join(" and ")} share the win` : `${winners[0]} wins`}, ${[...scores].sort((a, b) => b - a).join(" to ")}. Final scoring counted unfinished features and fields.</p>${points}`
    : `<p>${turn.discarded.length ? `${plural(turn.discarded.length, "tile")} fit nowhere and left the game. ` : ""}${nameOf(turn.player)} placed a tile${where ? ` and put a meeple on ${where}` : ""}.</p>${points}`;
  const label = !step ? "Start" : turn ? `Turn ${step} of ${record!.turns.length}` : "Final score";
  $("#turn").textContent = label;
  const line = $<HTMLInputElement>("#line"); line.value = String(step); line.setAttribute("aria-valuetext", label); line.style.setProperty("--done", `${(100 * step) / last}%`);
  $<HTMLButtonElement>("#back").disabled = step === 0; $<HTMLButtonElement>("#forward").disabled = step === last;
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
  if (on && step === last) goTo(0);
  playing = on; due = performance.now() + 400 / speed();
  const button = $("#play"); button.innerHTML = icon(on ? ICONS.pause : ICONS.play, !on); button.setAttribute("aria-label", on ? "Pause" : "Play");
  $("#move").setAttribute("aria-live", on ? "off" : "polite"); // Do not read every turn aloud during playback.
}
const byHand = (next: number) => { play(false); goTo(next); };

function frame(): void {
  const now = performance.now();
  rig.update(); // Before the next turn starts a new move, or a slow device would never finish one.
  if (playing && now >= due) { due = now + 1000 / speed(); goTo(step + 1); if (step === last) play(false); }
  if (drop) {
    const t = Math.min(1, (now - drop.start) / drop.length);
    if (t === 1) drop = null;
    board.arrive(t); redraw();
  }
  if (stale) { stale = false; render(); } // An unchanged picture costs nothing.
}

function resize(): void {
  const [w, h] = picture ? [1600, 1000] : [view.clientWidth, view.clientHeight];
  if (!w || !h) return;
  renderer.setPixelRatio(picture ? Number(query.get("sharp") ?? 1) : Math.min(devicePixelRatio, 2)); renderer.setSize(w, h);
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
  $<HTMLInputElement>("#line").max = String(last);
  $("#back").onclick = () => byHand(step - 1); $("#forward").onclick = () => byHand(step + 1); $("#play").onclick = () => play(!playing);
  $("#line").oninput = (e) => byHand(Number((e.target as HTMLInputElement).value));
  $("#fit").onclick = () => rig.fit(tiles.slice(0, count())); $("#in").onclick = () => rig.zoom(1.4); $("#out").onclick = () => rig.zoom(1 / 1.4);
  $("#above").onclick = () => { rig.setFlat(!rig.flat); $("#above").setAttribute("aria-pressed", String(rig.flat)); draw(); };
  $("#scenery").onclick = () => { scenery = !scenery; $("#scenery").setAttribute("aria-pressed", String(scenery)); draw(); };

  const menu = $<HTMLSelectElement>("#table");
  menu.innerHTML = Object.entries(TABLES).map(([kind, { name }]) => `<option value="${kind}">${name}</option>`).join(""); menu.value = table;
  menu.onchange = () => { board.room!.setTable(menu.value as TableKind); const address = new URL(location.href); address.searchParams.set("table", menu.value); history.replaceState(null, "", address); redraw(); };

  // A click selects, a drag moves the camera. A second finger always means moving.
  let down: { x: number; y: number } | null = null;
  canvas.addEventListener("pointerdown", (e) => { down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY } : null; });
  canvas.addEventListener("pointerup", (e) => {
    if (!down || !game || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    const box = canvas.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - box.x) / box.width) * 2 - 1, 1 - ((e.clientY - box.y) / box.height) * 2), rig.camera);
    choose(board.pick(ray));
  });

  document.addEventListener("keydown", (e) => {
    const on = e.target as HTMLElement;
    if (e.ctrlKey || e.metaKey || e.altKey || on.matches("input, select")) return;
    const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (e.key === " " && !on.matches("button")) play(!playing);
    else if (e.key === "Escape") choose(null);
    else if (on === canvas && arrow) walk(arrow[0]!, arrow[1]!);
    else if (on === canvas && e.key === "Enter") { const tile = selected?.tile ?? count() - 1; selectTile(tile, selected ? placesOn(tile).indexOf(selected.segment) + 1 : 0); }
    else if (on === canvas && (e.key === "+" || e.key === "=")) rig.zoom(1.4);
    else if (on === canvas && e.key === "-") rig.zoom(1 / 1.4);
    else if (on === canvas && /^[qe]$/i.test(e.key)) rig.turn(/q/i.test(e.key) ? -30 : 30);
    else if (arrow?.[1] === 0) byHand(step + arrow[0]!);
    else if (e.key === "Home") byHand(0);
    else if (e.key === "End") byHand(last);
    else return;
    e.preventDefault();
  });
  new ResizeObserver(resize).observe(view);
}

if (record) {
  document.title = `${nameOf(0)} against ${nameOf(1)}, Carcassonne Research Lab`;
  $("#title").textContent = record.agents.map((_, p) => nameOf(p)).join(" against ");
}
resize();
const wanted = query.has("turn") ? Number(query.get("turn")) || 0 : picture ? tiles.length - 1 : 0;
for (const stop of query.get("via")?.split(",").map(Number) ?? []) goTo(stop, false); // For checking that the way to a turn does not matter.
if (picture === "top") rig.setFlat(true);
if (record) goTo(wanted, false); else { draw(); rig.fit(tiles, 0); }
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
  listen(); play(false);
  await renderer.setAnimationLoop(frame);
}
