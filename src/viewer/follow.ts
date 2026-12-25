// Follows a game on a real table: tiles by hand from a picker, or from a photo, with a forecast of who will win and the best turns for a tile.
import * as THREE from "three/webgpu";
import { ICONS } from "../design/icons.ts";
import { TABLE, THEMES, WOOD, cssVariables } from "../design/tokens.ts";
import { type Rotation, START_TILE, TILES, segments, tileType } from "../engine/tiles.ts";
import { type Advice, LEVELS, STRONGEST, type Style, THINKING } from "../evaluation/advice.ts";
import type { Forecast } from "../evaluation/futures.ts";
import { MEEPLE_COLORS, type MeepleColor } from "../vision/meeples.ts";
import { Rig } from "./camera.ts";
import { tilePicture } from "./ground.ts";
import { type PlacedTile, TILE, meepleSpot } from "./layout.ts";
import type { Reading } from "./reader.ts";
import { type Real, claimable, fromPhoto, left, newGame, placesFor, playTurn, problem, putMeeple, putTile, restoreReal, shieldTwin, takeTile, tileAt, tileName, turnsAt } from "./real.ts";
import { buildBoard, createRenderer } from "./scene.ts";

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
document.documentElement.style.cssText = cssVariables(THEMES.analysis);
addEventListener("unhandledrejection", () => { if ($("#wait")) $("#wait").textContent = "The board could not be loaded. Reload the page to try again."; });

const SAVED = "carcassonne-real-game", START: PlacedTile = { tile: START_TILE, x: 0, y: 0, rotation: 0 };
let game = restoreReal(localStorage.getItem(SAVED)), past: Real[] = [];

/** What the panel is about. */
type Mode = { kind: "idle" } | { kind: "setup" } | { kind: "reading" }
  | { kind: "pick"; replace?: PlacedTile } | { kind: "place"; tile: string }
  | { kind: "trial"; tile: PlacedTile; spots: string[]; claim: string | null }
  | { kind: "edit"; x: number; y: number };
let mode: Mode = { kind: game ? "idle" : "setup" }, chosen: MeepleColor[] = game?.players ?? ["red", "blue"], notice = "";
/** Tiles from the last photo worth a second look, and what the photo showed at each square. */
let check: string[] = [], crops = new Map<string, HTMLCanvasElement>();

/** How the best turns are found, and when they are shown without asking: never, always, or for one color. */
const ADVISER = "carcassonne-adviser";
let style: Style = { ...STRONGEST }, when = "ask", settingsOpen = false;
try {
  const kept = JSON.parse(localStorage.getItem(ADVISER)!) as { style: Style; when: string };
  if (kept.style.thinking in THINKING && [kept.style.rivals, kept.style.meeples, kept.style.promises].every((l) => l in LEVELS)) { style = { ...kept.style }; when = String(kept.when); }
} catch { /* Nothing stored yet. */ }
/** The advice for one tile on one board. It goes when either changes. */
let advice: { game: Real; tile: string; found: Advice | null; failed: boolean; /** Put the best move on the board when it is found. */ place: boolean; /** Which of the moves is highlighted before a tile is placed. */ shown: number } | null = null, adviser: Worker | null = null, highlighted: number | null = null;

const renderer = await createRenderer({ powerPreference: "high-performance" }), view = $("#view"), canvas = renderer.domElement;
view.prepend(canvas); canvas.tabIndex = 0; canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", "The board. Every tile can also be changed with the buttons.");
// shortcut: like a live game, a board more than 10 tiles from the start hangs over the table.
const board = await buildBoard(game?.tiles ?? [START], 7, { table: TABLE, area: { x: -10.5 * TILE, z: -10.5 * TILE, width: 21 * TILE, depth: 21 * TILE } }, MEEPLE_COLORS.map((c) => WOOD[c]));
$("#wait").remove();
let stale = true, scenery = true;
const redraw = () => { stale = true; }, rig = new Rig(canvas, 45, redraw);

const icon = (path: string, filled = false) => `<svg viewBox="0 0 24 24" aria-hidden="true" class="${filled ? "filled" : ""}"><path d="${path}"/></svg>`;
const title = (text: string) => text[0]!.toUpperCase() + text.slice(1);
const wood = (color: MeepleColor) => `<span class="badge wood" style="color:${WOOD[color]}">${icon(ICONS.meeple, true)}</span>`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const KINDS: Record<string, [string, string]> = { c: ["City", ICONS.city], r: ["Road", ICONS.road], f: ["Field", ICONS.field], m: ["Monastery", ICONS.monastery] };
/** Names for the places on a tile, numbered when there are several of a kind. */
const placeNames = (places: string[]) => places.map((s) => { const same = places.filter((p) => p[0] === s[0]); return KINDS[s[0]!]![0] + (same.length > 1 ? ` ${same.indexOf(s) + 1}` : ""); });
const colorOf = (player: number) => MEEPLE_COLORS.indexOf(game!.players[player]!);
const key = (t: { x: number; y: number }) => `${t.x},${t.y}`;

// ---- The board ----
function draw(): void {
  const trial = mode.kind === "trial" ? mode : null, tiles = [...(game?.tiles ?? [START]), ...(trial ? [trial.tile] : [])];
  const meeples = (game?.meeples ?? []).map((m) => meepleSpot(tileAt(game!, m.x, m.y)!, m.segment, colorOf(m.player)));
  const spots = trial ? trial.spots.map((s, segment) => ({ ...meepleSpot(trial.tile, s, colorOf(game!.next)), segment })) : [];
  board.use(tiles); board.show({ count: tiles.length, meeples, scenery, flat: rig.flat, spots });
  const color = game ? WOOD[game.players[game.next]!] : WOOD.red, tile = mode.kind === "place" ? mode.tile : trial?.tile.tile;
  const free = game && tile ? placesFor(game, tile).filter((p) => !trial || key(p) !== key(trial.tile)) : [];
  board.offer(free, spots, trial?.claim ? trial.spots.indexOf(trial.claim) : null, THEMES.analysis.text);
  // Before a tile is placed, the chosen suggestion. After that the best one, unless the tile lies there.
  const which = trial ? 0 : advice?.shown ?? 0, to = advised(which);
  highlighted = to && !(trial && key(trial.tile) === key(to.tile)) ? which : null;
  board.suggest(to && highlighted !== null ? { tile: to.tile, meeple: to.segment ? meepleSpot(to.tile, to.segment, colorOf(game!.next)) : null } : null, color);
  const edited = mode.kind === "edit" ? tiles.findIndex((t) => key(t) === key(mode as { x: number; y: number })) : -1;
  if (trial) board.frame(tiles.length - 1, color); else board.frame(edited >= 0 ? edited : null, THEMES.analysis.text);
  board.highlight([]);
  if (rig.following) rig.fit([...tiles, ...free.map((p) => ({ ...START, ...p }))], 200);
  redraw();
}

function go(next: Mode, say = ""): void {
  if (advice && (advice.game !== game || (next.kind === "place" ? next.tile : next.kind === "trial" ? next.tile.tile : null) !== advice.tile)) stopAdvice();
  mode = next; notice = say; panel(); draw();
}

/** Makes a change that can be undone. */
function change(next: Real, then: Mode = { kind: "idle" }, say = ""): void {
  if (game) past = [...past.slice(-49), game];
  game = next; save(); go(then, say); standings();
}
function save(): void { try { localStorage.setItem(SAVED, JSON.stringify(game)); } catch { /* Without storage the game lasts until the page closes. */ } }

// ---- The panel ----
function panel(): void {
  const p = $("#yours"), focused = (document.activeElement as HTMLElement | null)?.dataset.key;
  $("#standings").hidden = !game || mode.kind === "setup";
  const say = notice ? `<p>${notice}</p>` : "", acts: Record<string, () => void> = {}, pictures: [string, HTMLCanvasElement][] = [];
  const button = (name: string, label: string, act: () => void, kind = "", more = "") => { acts[name] = act; return `<button data-key="${name}" class="${kind}" ${more}>${label}</button>`; };
  const best = (tile: string, kind: string): string => {
    if (problem(game!)) return "<p>Correct the mistake on the board to see the best move.</p>";
    if (!advice) return button("best", "Place best move", () => askAdvice(tile, true), kind);
    if (advice.failed) return "<p>The best move could not be worked out for this board.</p>";
    if (!advice.found) return `<p class="thinking">Looking for ${game!.players[game!.next]}'s best move.</p>`;
    const now = mode.kind === "trial" ? mode : null;
    return `<fieldset class="advice"><legend>Best moves for ${game!.players[game!.next]}</legend>${advice.found.turns.map((a, i) => {
      const t: PlacedTile = { tile, x: a.x, y: a.y, rotation: a.rotation }, places = claimable(game!, t), gain = playTurn(game!, t, a.segment).scores[game!.next]! - game!.scores[game!.next]!;
      pictures.push([`best${i}`, tilePicture(tile, a.rotation)]);
      return button(`best${i}`, `<span><strong>${a.segment ? `Meeple on ${placeNames(places)[places.indexOf(a.segment)]!.toLowerCase()}` : "No meeple"}</strong>${gain ? `, scores ${gain}` : ""}<br>${i === 0 ? "Best found" : a.behind < 0.5 ? "About as good" : `${a.behind.toFixed(1)} points weaker`}</span>`, () => (now ? placeAdvised(i) : point(i)), "", `aria-pressed="${now ? key(now.tile) === key(t) && now.tile.rotation === a.rotation && now.claim === a.segment : i === advice!.shown}"`);
    }).join("")}${now ? "" : button("there", advice.shown ? "Place this move" : "Place best move", () => placeAdvised(advice!.shown), "main")}</fieldset>`;
  };
  const select = (name: string, label: string, value: string, options: [string, string][]) => `<label>${label}<select data-key="set-${name}" data-setting="${name}">${options.map(([v, text]) => `<option value="${v}" ${v === value ? "selected" : ""}>${text}</option>`).join("")}</select></label>`;
  const settings = () => `<details class="meeples" ${settingsOpen ? "open" : ""}><summary data-key="settings">Best move settings</summary>
    ${select("when", "Show it", when, [["ask", "When I ask"], ["always", "On every turn"], ...game!.players.map((c): [string, string] => [c, `On ${c}'s turns`])])}
    ${select("thinking", "Thinking", style.thinking, [["quick", "Quick"], ["master", "Like the master"], ["deep", "Deep, strongest"]])}
    ${select("rivals", "Opponents", style.rivals, [["off", "Ignore them"], ["normal", "Normal"], ["more", "Hold them back"]])}
    ${select("meeples", "Meeples", style.meeples, [["off", "Spend freely"], ["normal", "Normal"], ["more", "Save more"]])}
    ${select("promises", "Unfinished features", style.promises, [["off", "Only sure points"], ["normal", "Normal"], ["more", "Expect more"]])}
    <p>It plays each move on for six turns with shuffled tiles and compares the results. "Normal" was tuned to win. It finds strong moves, not provably perfect ones.</p></details>`;
  let html = "";
  if (mode.kind === "setup") {
    html = `<h2>Follow a real game</h2>${say}<p>Copy the game on your table, tile by tile or from a photo, and see who is ahead and what the best move is.</p>
      <fieldset><legend>Who is playing? Choose in playing order.</legend><div class="choices">${MEEPLE_COLORS.map((c) => button(c, `${wood(c)}${title(c)}${chosen.includes(c) ? ` ${chosen.indexOf(c) + 1}` : ""}`, () => { chosen = chosen.includes(c) ? chosen.filter((o) => o !== c) : [...chosen, c]; panel(); }, "", `aria-pressed="${chosen.includes(c)}"`)).join("")}</div></fieldset>
      ${button("photo", "Start from a photo", askPhoto, "main", chosen.length < 2 ? "disabled" : "")}${button("first", "Start with the first tile", () => { rig.following = true; change(newGame(chosen)); showTip(); }, "", chosen.length < 2 ? "disabled" : "")}
      ${game ? button("keep", "Keep the game I have", () => go({ kind: "idle" }), "quiet") : ""}`;
  } else if (mode.kind === "reading") html = '<h2>Reading your photo</h2><p>This takes a few seconds. The photo stays on this device.</p>';
  else if (mode.kind === "pick") {
    const { replace } = mode;
    html = `<h2>${replace ? "Which tile is it really?" : "Which tile was drawn?"}</h2><div class="picker">${TILES.map((t) => {
      const n = left(game!, t.id), use = replace?.tile === t.id;
      pictures.push([`tile-${t.id}`, tilePicture(t.id, 0)]);
      return button(`tile-${t.id}`, `<span>${n} left</span>`, () => pickTile(t.id), "", `aria-label="${tileName(t.id)}, ${n} left" title="${tileName(t.id)}" ${n < 1 && !use ? "disabled" : ""}`);
    }).join("")}</div>${button("cancel", "Cancel", () => go(replace ? { kind: "edit", x: replace.x, y: replace.y } : { kind: "idle" }), "quiet")}`;
  } else if (mode.kind === "place") html = `<h2>Where does it go?</h2><p>${placesFor(game!, mode.tile).length ? `Choose one of ${plural(placesFor(game!, mode.tile).length, "marked place")} on the board.` : "This tile fits nowhere. Put it aside and draw another."}</p>
      ${placesFor(game!, mode.tile).length ? best(mode.tile, "main") : ""}
      <div class="choices">${button("next", "First place", nextPlace)}${button("cancel", "Other tile", () => go({ kind: "pick" }), "quiet")}</div>${settings()}`;
  else if (mode.kind === "trial") {
    const { tile, spots, claim } = mode, turns = turnsAt(game!, tile.tile, tile.x, tile.y), names = placeNames(spots), mover = title(game!.players[game!.next]!), sound = !problem(game!);
    pictures.push(["hand", tilePicture(tile.tile, tile.rotation)]);
    html = `<h2>${mover}'s turn</h2>${best(tile.tile, "")}<div class="hand" data-picture="hand"><p>Change the place, turn or meeple if you like. Nothing counts until you confirm.</p></div>
      <div class="choices">${button("next", "Next place", nextPlace)}${button("turn", "Turn tile (R)", turnTrial, "", turns.length < 2 ? "disabled" : "")}</div>
      <fieldset><legend>${mover}'s meeple</legend><div class="choices">${button("none", "None", () => go({ ...(mode as typeof mode & { kind: "trial" }), claim: null }), "", `aria-pressed="${claim === null}"`)}${spots.map((s, i) => button(`s${s}`, `${icon(KINDS[s[0]!]![1])}${names[i]}`, () => go({ ...(mode as typeof mode & { kind: "trial" }), claim: s }), "", `aria-pressed="${claim === s}"`)).join("")}</div></fieldset>
      ${button("play", "Confirm move", () => { const before = game!, after = playTurn(before, tile, claim), gains = after.scores.flatMap((s, i) => (s > before.scores[i]! ? [`${title(after.players[i]!)} +${s - before.scores[i]!}`] : [])); change(after, { kind: "idle" }, gains.length ? `Points: ${gains.join(", ")}.` : ""); }, "main", sound ? "" : "disabled")}
      ${button("only", "Add without counting points", () => change(claim === null ? putTile(game!, tile) : putMeeple(putTile(game!, tile), tile.x, tile.y, claim, game!.next)))}
      ${button("cancel", "Cancel", () => go({ kind: "idle" }), "quiet")}${settings()}`;
  } else if (mode.kind === "edit") {
    const { x, y } = mode, t = tileAt(game!, x, y)!, twin = shieldTwin(t.tile), places = segments(tileType(t.tile)), names = placeNames(places), crop = crops.get(key(t)), stay: Mode = { kind: "edit", x, y };
    const replaceBy = (n: PlacedTile) => { check = check.filter((c) => c !== key(n)); change(putTile(game!, n), stay); };
    pictures.push(["now", tilePicture(t.tile, t.rotation)]);
    if (crop) pictures.push(["photo-crop", crop]);
    html = `<h2>${tileName(t.tile)}</h2>${say}<div class="pictures"><figure data-picture="now"><figcaption>On the board</figcaption></figure>${crop ? '<figure data-picture="photo-crop"><figcaption>In your photo</figcaption></figure>' : ""}</div>
      <div class="choices">${button("change", "Change tile", () => go({ kind: "pick", replace: t }))}${button("turn", "Turn tile (R)", turnEdited)}
      ${twin ? button("shield", t.tile.endsWith("-pennant") ? "Remove shield" : "Add shield", () => replaceBy({ ...t, tile: twin })) : ""}${button("remove", "Remove tile", () => { check = check.filter((c) => c !== key(t)); change(takeTile(game!, x, y)); }, "", game!.tiles.length < 2 ? "disabled" : "")}</div>
      <fieldset class="meeples"><legend>Meeples on this tile</legend>${places.map((s, i) => { const on = game!.meeples.find((m) => m.x === x && m.y === y && m.segment === s); return `<label>${names[i]}<select data-key="m${s}" data-place="${s}"><option value="">None</option>${game!.players.map((c, k) => `<option value="${k}" ${on?.player === k ? "selected" : ""}>${title(c)}</option>`).join("")}</select></label>`; }).join("")}</fieldset>
      ${check.includes(key(t)) ? button("fine", check.length > 1 ? "Correct, check the next one" : "Correct", () => { check = check.filter((c) => c !== key(t)); if (check.length) showCheck(); else go({ kind: "idle" }, "All checked."); }, "main") : button("done", "Done", () => go({ kind: "idle" }), "main")}`;
  } else {
    const wrong = problem(game!), over = TILES.every((t) => left(game!, t.id) <= 0);
    html = `<h2>${over ? "All tiles are placed" : `${title(game!.players[game!.next]!)} is next`}</h2>${say}
      ${wrong ? `<div class="problem"><p>${wrong.text}</p>${wrong.tile ? button("wrong", "Show it", () => edit(wrong.tile!)) : ""}</div>` : ""}
      ${check.length ? button("check", `Check ${plural(check.length, "uncertain tile")}`, showCheck, "main") : ""}
      ${over ? "" : button("add", "Add a tile", () => go({ kind: "pick" }), check.length ? "" : "main")}
      ${button("photo", "Update from a photo", askPhoto)}
      <p>Select a tile on the board to change it.</p>
      <div class="choices">${button("undo", "Undo", () => { game = past.pop()!; check = []; save(); go({ kind: "idle" }); standings(); }, "quiet", past.length ? "" : "disabled")}${button("new", "New game", () => go({ kind: "setup" }), "quiet")}</div>${over ? "" : settings()}`;
  }
  p.innerHTML = html;
  for (const [name, picture] of pictures) (p.querySelector(`[data-picture="${name}"]`) ?? p.querySelector(`[data-key="${name}"]`))!.prepend(picture);
  for (const b of p.querySelectorAll<HTMLButtonElement>("button[data-key]")) b.onclick = acts[b.dataset.key!]!;
  for (const s of p.querySelectorAll<HTMLSelectElement>("[data-place]")) {
    const { x, y } = mode as { x: number; y: number };
    s.onfocus = () => { board.highlight([{ tile: game!.tiles.findIndex((t) => t.x === x && t.y === y), segment: s.dataset.place! }], THEMES.reading.panel); redraw(); };
    s.onchange = () => change(putMeeple(game!, x, y, s.dataset.place!, s.value === "" ? null : Number(s.value)), mode);
  }
  for (const s of p.querySelectorAll<HTMLSelectElement>("[data-setting]")) s.onchange = () => {
    const name = s.dataset.setting!;
    if (name === "when") when = s.value; else style = { ...style, [name]: s.value };
    try { localStorage.setItem(ADVISER, JSON.stringify({ style, when })); } catch { /* The settings last until the page closes. */ }
    if (advice && name !== "when") askAdvice(advice.tile, advice.place && !advice.found);
  };
  p.querySelector("details")?.addEventListener("toggle", (e) => { settingsOpen = (e.target as HTMLDetailsElement).open; });
  if (focused) p.querySelector<HTMLElement>(`[data-key="${focused}"]`)?.focus(); // The buttons were made anew.
}

function edit(t: { x: number; y: number }): void { go({ kind: "edit", x: t.x, y: t.y }); rig.reveal(t.x * TILE, -t.y * TILE); }
function showCheck(): void { const [x, y] = check[0]!.split(",").map(Number); edit({ x: x!, y: y! }); }

function pickTile(tile: string): void {
  if (mode.kind !== "pick") return;
  if (!mode.replace) {
    go({ kind: "place", tile });
    if ((when === "always" || when === game!.players[game!.next]) && !problem(game!) && placesFor(game!, tile).length) askAdvice(tile, false);
    return;
  }
  // Keep the turn if it fits, or take one that does.
  const { x, y, rotation } = mode.replace, others = { ...game!, tiles: game!.tiles.filter((t) => t.x !== x || t.y !== y) }, turns = turnsAt(others, tile, x, y);
  check = check.filter((c) => c !== `${x},${y}`);
  change(putTile(game!, { tile, x, y, rotation: turns.includes(rotation) ? rotation : turns[0] ?? rotation }), { kind: "edit", x, y });
}
function tryAt(tile: string, x: number, y: number, rotation: Rotation = turnsAt(game!, tile, x, y)[0]!): void {
  const t = { tile, x, y, rotation };
  go({ kind: "trial", tile: t, spots: claimable(game!, t), claim: null }); rig.reveal(x * TILE, -y * TILE);
}
function nextPlace(): void {
  const now = mode.kind === "trial" ? mode.tile : null, tile = now?.tile ?? (mode as { tile: string }).tile, places = placesFor(game!, tile);
  const p = places[(places.findIndex((q) => now && key(q) === key(now)) + 1) % places.length];
  if (p) tryAt(tile, p.x, p.y);
}
function turnTrial(): void {
  if (mode.kind !== "trial") return;
  const { tile, x, y, rotation } = mode.tile, turns = turnsAt(game!, tile, x, y);
  if (turns.length > 1) tryAt(tile, x, y, turns[(turns.indexOf(rotation) + 1) % turns.length]!);
}
/** Any turn is allowed here, because the neighbors may be what is wrong. */
function turnEdited(): void {
  if (mode.kind !== "edit") return;
  const t = tileAt(game!, mode.x, mode.y)!;
  change(putTile(game!, { ...t, rotation: ((t.rotation + 1) & 3) as Rotation }), mode);
}

// ---- The best turns ----
function stopAdvice(): void { adviser?.terminate(); adviser = null; advice = null; }
/** Finds the best moves. They are highlighted, or the best one is placed if that was asked and nothing else was chosen meanwhile. */
function askAdvice(tile: string, place: boolean): void {
  const before = mode;
  stopAdvice();
  const asked = { game: game!, tile, found: null as Advice | null, failed: false, place, shown: 0 }, { scores, next, tiles, meeples } = game!;
  advice = asked;
  const worker = adviser = new Worker(new URL("./adviser.ts", import.meta.url), { type: "module" });
  const done = () => { worker.terminate(); if (adviser === worker) adviser = null; };
  worker.onerror = () => { done(); asked.failed = true; panel(); };
  worker.onmessage = (e: MessageEvent<Advice>) => { done(); asked.found = e.data; if (place && mode === before) placeAdvised(0); else if (mode.kind === "place") point(0); else { panel(); draw(); } };
  worker.postMessage({ position: { scores, next, tiles, meeples }, tile, style });
  panel();
}
/** One of the best moves, if they are known. */
function advised(i = 0): { tile: PlacedTile; segment: string | null } | null {
  const a = advice?.found?.turns[i];
  return a ? { tile: { tile: advice!.tile, x: a.x, y: a.y, rotation: a.rotation }, segment: a.segment } : null;
}
/** Highlights one of the best moves without placing it. */
function point(i: number): void {
  advice!.shown = i;
  const { x, y } = advised(i)!.tile;
  panel(); draw(); rig.reveal(x * TILE, -y * TILE);
}
/** Puts one of the best moves on the board, where it can still be changed. */
function placeAdvised(i: number): void {
  const { tile, segment } = advised(i)!;
  go({ kind: "trial", tile, spots: claimable(game!, tile), claim: segment }); rig.reveal(tile.x * TILE, -tile.y * TILE);
}

// ---- Photos ----
const askPhoto = () => $("#photo").click();
/** Longest side the reader gets. More detail costs time and adds nothing. */
const PHOTO_SIZE = 1200;

async function usePhoto(file: File): Promise<void> {
  const starting = mode.kind === "setup", base = starting ? { ...newGame(chosen), tiles: [] } : game!, back: Mode = { kind: starting ? "setup" : "idle" };
  go({ kind: "reading" });
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); } catch { go(back, "This file could not be opened as a picture. Try a JPEG or PNG."); return; }
  const scale = Math.min(1, PHOTO_SIZE / Math.max(bitmap.width, bitmap.height)), width = Math.round(bitmap.width * scale), height = Math.round(bitmap.height * scale);
  const paper = Object.assign(document.createElement("canvas"), { width, height }), pen = paper.getContext("2d", { willReadFrequently: true })!;
  pen.imageSmoothingQuality = "high"; pen.drawImage(bitmap, 0, 0, width, height); bitmap.close();
  const { data } = pen.getImageData(0, 0, width, height), reader = new Worker(new URL("./reader.ts", import.meta.url), { type: "module" });
  const reading = await new Promise<Reading | null | undefined>((done) => {
    reader.onmessage = (e: MessageEvent<Reading | null>) => done(e.data); reader.onerror = () => done(undefined);
    reader.postMessage({ photo: { width, height, data }, colors: base.players }, [data.buffer]);
  });
  reader.terminate();
  if (!reading) { go(back, reading === null ? "No board was found. Take the photo from straight above, with the whole board in it and no strong glare." : "The photo could not be read. Try again."); return; }
  const { game: next, added, same, finished, at } = fromPhoto(base, reading), way = reading.tiles.length ? at(0, 0) : { x: 0, y: 0 }, east = at(1, 0), quarters = ["1,0", "0,-1", "-1,0", "0,1"].indexOf(`${east.x - way.x},${east.y - way.y}`);
  if (!same) crops = new Map();
  check = [];
  const fresh = new Set(added.map(key));
  reading.tiles.forEach((t, i) => {
    const place = key(at(t.x, t.y)); crops.set(place, cropOf(paper, reading.quads[i]!, quarters));
    if (fresh.has(place) && reading.unsure[i]) check.push(place);
  });
  const lost = reading.meeples.length - next.meeples.length - finished.length;
  rig.following = true; if (starting) showTip();
  change(next, { kind: "idle" }, `${same ? (added.length ? `Added ${plural(added.length, "new tile")}.` : "No new tiles.") : `Read ${plural(added.length, "tile")}.`} ${plural(next.meeples.length, "meeple")} on the board.${lost > 0 ? ` ${plural(lost, "meeple")} could not be placed.` : ""}${finished.length ? ` Left out because they stand on something finished: ${finished.join(", ")}. Score those and take the meeples back.` : ""} Compare it with your table, then enter the scores and select who is next.`);
}

/** One tile cut from the photo, turned like the board. */
function cropOf(paper: HTMLCanvasElement, quad: Reading["quads"][number], quarters: number): HTMLCanvasElement {
  const xs = quad.map((p) => p.x), ys = quad.map((p) => p.y), size = 176, out = Object.assign(document.createElement("canvas"), { width: size, height: size }), pen = out.getContext("2d")!;
  const x = Math.min(...xs), y = Math.min(...ys);
  pen.translate(size / 2, size / 2); pen.rotate((quarters * Math.PI) / 2);
  pen.drawImage(paper, x, y, Math.max(...xs) - x, Math.max(...ys) - y, -size / 2, -size / 2, size, size);
  return out;
}

// ---- Scores and forecast ----
let forecaster: Worker | null = null;
function standings(): void {
  if (!game) return;
  const { players, scores, next } = game;
  $("#real-scores").innerHTML = players.map((c, i) => `<li>${wood(c)}<button class="name" aria-pressed="${i === next}" title="Set ${c} as the next player">${title(c)}</button><input type="number" inputmode="numeric" min="0" max="999" value="${scores[i]}" aria-label="Score of ${c}"><div class="chance"></div></li>`).join("");
  document.querySelectorAll<HTMLButtonElement>("#real-scores .name").forEach((b, i) => { b.onclick = () => change({ ...game!, next: i }, mode); });
  document.querySelectorAll<HTMLInputElement>("#real-scores input").forEach((input, i) => {
    input.onfocus = () => input.select();
    input.onchange = () => change({ ...game!, scores: game!.scores.with(i, Math.max(0, Math.min(999, Math.round(Number(input.value) || 0)))) }, mode);
  });
  judge();
}

function judge(): void {
  forecaster?.terminate(); forecaster = null;
  $("#ahead").textContent = "Score";
  if (problem(game!)) { $("#how").textContent = "The forecast starts when the board has no mistakes."; return; }
  $("#how").textContent = "Playing out the rest of the game.";
  forecaster = new Worker(new URL("./forecaster.ts", import.meta.url), { type: "module" });
  forecaster.onerror = () => { $("#how").textContent = "The forecast could not be made for this board."; };
  forecaster.onmessage = (e: MessageEvent<Forecast & { done: boolean }>) => {
    const { players, now, futures, done } = e.data, best = Math.max(...players.map((p) => p.win)), leader = players.findIndex((p) => p.win === best), second = Math.max(...players.filter((_, i) => i !== leader).map((p) => p.win));
    document.querySelectorAll<HTMLElement>("#real-scores .chance").forEach((d, i) => {
      const p = players[i]!, win = Math.round(100 * p.win);
      d.innerHTML = `<i style="--win:${win}%"></i><span><strong>${win}% to win</strong>, about ${Math.round(p.points)} points at the end (${p.low} to ${p.high}). ${now[i]} if it ended now.</span>`;
    });
    $("#ahead").textContent = best - second < 0.1 ? "Too close to call" : `${title(game!.players[leader]!)} is ahead`;
    $("#how").textContent = `From ${futures} possible endings, with every player equally strong.${done ? " Real players differ, so read it as a guide." : ""}`;
  };
  forecaster.postMessage({ scores: game!.scores, next: game!.next, tiles: game!.tiles, meeples: game!.meeples });
}

// ---- Controls ----
/** Points out the view button every time a game is opened. */
function showTip(): void { $("#tip").hidden = false; }
function closeTip(): void { $("#tip").hidden = true; }
$("#got-it").onclick = () => { closeTip(); canvas.focus(); };
addEventListener("pageshow", (e) => { if (e.persisted && game && mode.kind !== "setup") showTip(); }); // The browser can bring the page back without loading it.

function resize(): void {
  const w = view.clientWidth, h = view.clientHeight;
  if (!w || !h) return;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(2.8e6 / (w * h)))); renderer.setSize(w, h); rig.resize(w / h); redraw();
}
$("#fit").innerHTML = icon(ICONS.frameBoard); $("#above").innerHTML = icon(ICONS.topView);
$("#fit").onclick = () => rig.fit(game?.tiles ?? [START]); $("#in").onclick = () => rig.zoom(1.4); $("#out").onclick = () => rig.zoom(1 / 1.4);
$("#above").onclick = () => { closeTip(); rig.setFlat(!rig.flat); $("#above").setAttribute("aria-pressed", String(rig.flat)); draw(); };
$("#scenery").onclick = () => { scenery = !scenery; $("#scenery").setAttribute("aria-pressed", String(scenery)); draw(); };
$<HTMLInputElement>("#photo").onchange = (e) => { const input = e.target as HTMLInputElement, file = input.files?.[0]; input.value = ""; if (file) void usePhoto(file); };

let down: { x: number; y: number } | null = null; // A click selects, a drag moves the camera.
canvas.addEventListener("pointerdown", (e) => { down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY } : null; });
canvas.addEventListener("pointerup", (e) => {
  if (!down || !game || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || mode.kind === "setup" || mode.kind === "reading") return;
  const box = canvas.getBoundingClientRect(), ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - box.x) / box.width) * 2 - 1, 1 - ((e.clientY - box.y) / box.height) * 2), rig.camera);
  if (mode.kind === "place" || mode.kind === "trial") {
    const picked = board.pickOffer(ray);
    if (!picked) return;
    if ("segment" in picked) { if (mode.kind === "trial") { const s = mode.spots[picked.segment]!; go({ ...mode, claim: mode.claim === s ? null : s }); } }
    else if (highlighted !== null && key(advised(highlighted)!.tile) === key(picked)) placeAdvised(highlighted);
    else tryAt(mode.kind === "place" ? mode.tile : mode.tile.tile, picked.x, picked.y);
    return;
  }
  const hit = board.pick(ray);
  if (hit) go({ kind: "edit", x: game.tiles[hit.tile]!.x, y: game.tiles[hit.tile]!.y });
});
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).matches("input, select")) return;
  if (/^r$/i.test(e.key) && !e.repeat) { turnTrial(); turnEdited(); }
  else if (e.key === "Escape") { closeTip(); if (game && mode.kind !== "setup" && mode.kind !== "reading") go({ kind: "idle" }); }
});
new ResizeObserver(resize).observe(view);

resize(); rig.setFlat(true); $("#above").setAttribute("aria-pressed", "true"); rig.following = true;
panel(); draw(); standings();
if (game) showTip();
await renderer.setAnimationLoop(() => { rig.update(); if (stale) { stale = false; board.room?.follow(rig.camera); renderer.render(board.scene, rig.camera); } });
