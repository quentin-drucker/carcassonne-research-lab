// The scenes of the trailer that are not a page of the site. ?shot=NAME, then window.seek(seconds) draws exactly that moment.
import * as THREE from "three/webgpu";
import { texture, uniform } from "three/tsl";
import { TABLE, THEMES, WOOD } from "../../src/design/tokens.ts";
import { MEEPLE_COLORS } from "../../src/vision/meeples.ts";
import { type PlacedTile, TILE, meepleSpot } from "../../src/viewer/layout.ts";
import { readPhoto } from "../../src/viewer/reader.ts";
import { fromPhoto, newGame, tileAt } from "../../src/viewer/real.ts";
import { type Played, gameAt, meeplesOf, placedTiles } from "../../src/viewer/replay.ts";
import tables from "../../data/site/table-results.json" with { type: "json" };
import { level, overview, winShare } from "../../src/site/pages.ts";
import { buildBoard, createRenderer, direction } from "../../src/viewer/scene.ts";

const W = 1920, H = 1080, FPS = 60, stage = document.querySelector<HTMLElement>("#stage")!, shot = new URLSearchParams(location.search).get("shot")!;
declare global { interface Window { seek?: (t: number) => Promise<void> } }

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Eased progress of t between two moments. */
const ease = (t: number, from: number, to: number) => { const k = clamp((t - from) / (to - from)); return k * k * k * (k * (6 * k - 15) + 10); };

/** Where the camera looks and from where. `lens` is the radius of the lens: larger blurs more in front of and behind the target. */
interface Look { x: number; z: number; y?: number; azimuth: number; elevation: number; distance: number; lens?: number; fov?: number }

const renderer = await createRenderer({ powerPreference: "high-performance" });
renderer.setPixelRatio(1); renderer.setSize(W, H); stage.append(renderer.domElement);
const camera = new THREE.PerspectiveCamera(24, W / H, 1, 3000);
const options = { type: THREE.HalfFloatType, samples: 4 } as const, one = new THREE.RenderTarget(W, H, options), sum = new THREE.RenderTarget(W, H, { type: THREE.FloatType });
const share = uniform(1), add = new THREE.MeshBasicNodeMaterial({ blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true });
add.fragmentNode = texture(one.texture).mul(share);
const adding = new THREE.QuadMesh(add), last = new THREE.MeshBasicNodeMaterial({ depthTest: false, depthWrite: false }); last.colorNode = texture(sum.texture).rgb;
const showing = new THREE.QuadMesh(last);

function aim({ x, z, y = 0, azimuth, elevation, distance, fov = 24 }: Look, dx = 0, dy = 0): void {
  const back = direction(azimuth, elevation), target = new THREE.Vector3(x, y, z);
  camera.fov = fov; camera.updateProjectionMatrix();
  camera.up.set(0, 1, 0);
  if (elevation > 89) camera.up.copy(direction(azimuth, 0)).negate(); // Straight down there is no other up.
  camera.position.copy(target).addScaledVector(back, distance); camera.lookAt(target); camera.updateMatrixWorld();
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  camera.position.addScaledVector(right, dx).addScaledVector(up, dy); camera.lookAt(target); camera.updateMatrixWorld();
}

/** Averages many views through the lens over half a frame of time: depth of field, motion blur and smooth edges in one. */
function film(board: Awaited<ReturnType<typeof buildBoard>>, look: (t: number) => Look, t: number, samples = 160): void {
  share.value = 1 / samples;
  if (location.search.includes("direct")) { aim(look(t)); board.room?.follow(camera); renderer.setRenderTarget(null); renderer.render(board.scene, camera); return; }
  renderer.setRenderTarget(sum); renderer.setClearColor(0, 0); renderer.clear();
  for (let i = 0; i < samples; i++) {
    const at = look(t + ((i + 0.5) / samples - 0.5) / (2 * FPS)), r = (at.lens ?? 0) * Math.sqrt((i + 0.5) / samples), a = i * 2.39996;
    aim(at, r * Math.cos(a), r * Math.sin(a)); board.room?.follow(camera);
    renderer.autoClear = true; renderer.setRenderTarget(one); renderer.render(board.scene, camera);
    renderer.autoClear = false; renderer.setRenderTarget(sum); adding.render(renderer);
  }
  renderer.autoClear = true; renderer.setRenderTarget(null); showing.render(renderer);
}

const game = async (name: string): Promise<Played> => (await fetch(`../../data/replays/${name}.json`)).json();
const middle = (tiles: readonly PlacedTile[]) => { const xs = tiles.map((t) => t.x), ys = tiles.map((t) => t.y); return { x: ((Math.min(...xs) + Math.max(...xs)) / 2) * TILE, z: (-(Math.min(...ys) + Math.max(...ys)) / 2) * TILE, width: (Math.max(...xs) - Math.min(...xs) + 1) * TILE, depth: (Math.max(...ys) - Math.min(...ys) + 1) * TILE }; };

/** A finished board, seen along a path. */
async function still(name: string, look: (t: number, m: ReturnType<typeof middle>) => Look): Promise<(t: number) => Promise<void>> {
  const record = await game(name), tiles = placedTiles(record), board = await buildBoard(tiles, 7, { table: TABLE }), m = middle(tiles);
  board.show({ count: tiles.length, meeples: meeplesOf(gameAt(record, record.turns.length), tiles), scenery: true, flat: false });
  return async (t) => film(board, (s) => look(s, m), t);
}

const SHOTS: Record<string, () => Promise<(t: number) => Promise<void>>> = {
  /** Low over the walls and roads, out to the whole landscape. */
  flight: () => still("experts-4", (t, m) => {
    const k = clamp(t / 5);
    return { x: m.x + mix(-34, 14, k), z: m.z + mix(16, -4, k), y: 1.5, azimuth: mix(-118, -62, k), elevation: mix(9, 21, k), distance: mix(44, 108, k * k), lens: mix(1.1, 1.6, k), fov: 30 };
  }),
  finale: () => still("experts-5", (t, m) => {
    const k = ease(t, -1.5, 6);
    return { x: m.x, z: m.z, y: mix(2, 13, k), azimuth: mix(-150, -112, k), elevation: mix(26, 15, k), distance: mix(135, 262, k), lens: 1.4, fov: 30 };
  }),
  /** One whole game, laid faster and faster while the camera circles it. */
  async growth() {
    const record = await game("experts-4"), tiles = placedTiles(record), board = await buildBoard(tiles, 7, { table: TABLE }), m = middle(tiles), LAST = tiles.length - 1, LENGTH = 4.2;
    let shown = -1;
    const start = { x: 0, z: 0 };
    return async (t) => {
      const turns = LAST * clamp((t + 0.15) / LENGTH) ** 1.75, step = Math.min(LAST, Math.floor(turns) + 1), pace = (1.75 * LAST / LENGTH) * clamp((t + 0.15) / LENGTH) ** 0.75; // Turns per second.
      if (step !== shown) {
        shown = step; board.arrive(1);
        // Shadows are drawn for the board before the new tile, which gets its own when it lands.
        for (const n of [step - 1, step]) { board.show({ count: n + 1, meeples: meeplesOf(gameAt(record, n), tiles), scenery: true, flat: false }); if (n < step) { renderer.setRenderTarget(one); renderer.render(board.scene, camera); } }
      }
      board.arrive(t >= LENGTH ? 1 : clamp((turns - Math.floor(turns)) * Math.max(1, 3 / pace)));
      film(board, (s) => {
        const k = ease(s, -0.6, LENGTH + 0.4);
        return { x: mix(start.x, m.x, k), z: mix(start.z, m.z + 5, k), azimuth: mix(-20, -75, s / 5), elevation: mix(38, 52, k), distance: mix(74, 292, k), lens: mix(1.6, 0.8, k), fov: 26 };
      }, t, 128);
    };
  },
  /** The real numbers from the results page. */
  async results() {
    const { reading: c } = THEMES, names = ["expert", "realist", "spender", "loner", "instinct", "balanced"], total = Number(overview().match(/([\d,]+) simulated games/)![1]!.replaceAll(",", ""));
    const share = (a: string, b: string) => winShare(a, b, tables.duels.pairs).share, ahead = Math.round(100 * share("expert", "instinct")), name = (n: string) => n[0]!.toUpperCase() + n.slice(1), dark = (l: number) => (l === 1 || l === 5 ? c.panel : c.text);
    const cell = 128, gap = 5, X = 1010, Y = 216;
    stage.innerHTML = `<div style="position:absolute;inset:0;background:${c.page};color:${c.text};font:400 34px/1.35 'Alegreya Sans';font-variant-numeric:lining-nums tabular-nums">
      <div style="position:absolute;left:140px;top:206px;width:620px"><div id="n" style="font:500 148px/1 Alegreya;font-variant-numeric:lining-nums tabular-nums;letter-spacing:-.01em"></div><div style="font-size:44px;margin-top:6px">simulated games</div>
      <div id="b" style="margin-top:108px"><div style="font-size:38px;line-height:1.25">Thinking six turns ahead wins</div><div style="display:flex;align-items:center;gap:22px;margin-top:14px"><div style="width:440px;height:30px;border-radius:4px;background:${c.line};overflow:hidden"><i id="w" style="display:block;height:100%;background:${c.series[1]}"></i></div><strong id="p" style="font-size:54px;font-weight:700"></strong></div><div style="color:${c.mutedText};margin-top:10px;font-size:30px">of games against the same player<br>without looking ahead</div></div></div>
      ${names.map((a, i) => `<div style="position:absolute;right:${1920 - X + 24}px;top:${Y + i * cell}px;height:${cell}px;line-height:${cell}px;font-weight:700;font-size:32px">${name(a)}</div><div style="position:absolute;left:${X + i * cell}px;top:${Y - 62}px;width:${cell}px;text-align:center;font-weight:700;font-size:29px">${name(a)}</div>`).join("")}
      ${names.flatMap((a, i) => names.map((b, j) => a === b ? "" : `<div class="c" data-d="${i + j}" style="position:absolute;left:${X + j * cell + gap / 2}px;top:${Y + i * cell + gap / 2}px;width:${cell - gap}px;height:${cell - gap}px;border-radius:4px;display:grid;place-items:center;font-weight:700;font-size:34px;background:${c.diverging[level(share(a, b)) - 1]};color:${dark(level(share(a, b)))}">${Math.round(100 * share(a, b))}%</div>`)).join("")}
      <div style="position:absolute;left:${X}px;top:${Y + 6 * cell + 16}px;color:${c.mutedText};font-size:28px">Games won by the player on the left, two players</div></div>`;
    const $ = (s: string) => stage.querySelector<HTMLElement>(s)!;
    return async (t) => {
      $("#n").textContent = Math.round(total * (1 - (1 - clamp(t / 1.5)) ** 4)).toLocaleString("en-US");
      for (const d of stage.querySelectorAll<HTMLElement>(".c")) { const k = ease(t, 0.25 + Number(d.dataset.d) * 0.11, 0.65 + Number(d.dataset.d) * 0.11); d.style.opacity = String(k); d.style.transform = `scale(${mix(0.7, 1, k)})`; }
      const k = ease(t, 1.5, 2.6); $("#b").style.opacity = String(ease(t, 1.3, 1.7)); $("#w").style.width = `${ahead * k}%`; $("#p").textContent = `${Math.round(ahead * k)}%`;
    };
  },
  /** A real photo, read by the site's own reader, becomes the board. */
  async photo() {
    const bitmap = await createImageBitmap(await (await fetch("photo.jpeg")).blob()), scale = 1200 / Math.max(bitmap.width, bitmap.height), width = Math.round(bitmap.width * scale), height = Math.round(bitmap.height * scale);
    const paper = Object.assign(document.createElement("canvas"), { width, height }), pen = paper.getContext("2d")!; pen.imageSmoothingQuality = "high"; pen.drawImage(bitmap, 0, 0, width, height);
    const reading = readPhoto({ width, height, data: pen.getImageData(0, 0, width, height).data }, MEEPLE_COLORS)!, base = { ...newGame([...MEEPLE_COLORS]), tiles: [] };
    const { game: real, at } = fromPhoto(base, reading);
    console.log(`${reading.tiles.length} tiles, ${real.meeples.length} of ${reading.meeples.length} meeples, ${reading.unsure.filter(Boolean).length} unsure`);
    // The board stays turned like the photo.
    const seen = reading.tiles, board = await buildBoard(seen, 7, { table: TABLE, area: { x: -8 * TILE, z: -8 * TILE, width: 16 * TILE, depth: 16 * TILE } }, MEEPLE_COLORS.map((c) => WOOD[c])), m = middle(seen);
    const people = real.meeples.flatMap((p) => { const i = seen.findIndex((s) => { const q = at(s.x, s.y); return q.x === p.x && q.y === p.y; }); return i < 0 || !tileAt(real, p.x, p.y) ? [] : [meepleSpot(seen[i]!, p.segment, MEEPLE_COLORS.indexOf(real.players[p.player]!))]; });
    board.show({ count: seen.length, meeples: people, scenery: true, flat: true });
    let flat = true;

    // Tile corners in the photo and on the table give the one flat stretch that lays the photo over the board.
    const FOV = 20, FAR = (Math.max(m.depth, m.width * (H / W)) * 0.6) / Math.tan(THREE.MathUtils.degToRad(FOV / 2)), unit = H / 2 / (FAR * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    const pairs = seen.flatMap((s, i) => reading.quads[i]!.map((p, c) => ({ p: [p.x, p.y], q: [W / 2 + ((s.x + [-0.5, 0.5, 0.5, -0.5][c]!) * TILE - m.x) * unit, H / 2 + ((-s.y + [-0.5, -0.5, 0.5, 0.5][c]!) * TILE - m.z) * unit] })));
    const laid = homography(pairs), cover = Math.max(W / width, H / height), plain = [cover, 0, (W - width * cover) / 2, 0, cover, (H - height * cover) / 2, 0, 0];
    const from = invert([...laid, 1]), onPhoto = (x: number, y: number) => { const w = from[6]! * x + from[7]! * y + from[8]!; return { x: (from[0]! * x + from[1]! * y + from[2]!) / w, y: (from[3]! * x + from[4]! * y + from[5]!) / w }; };
    const squares = seen.map((_, i) => pairs.slice(4 * i, 4 * i + 4).map(({ q }) => onPhoto(q[0]!, q[1]!)));
    const overlay = Object.assign(document.createElement("canvas"), { width: W, height: H }), ink = overlay.getContext("2d")!; stage.append(overlay);
    const full = document.createElement("canvas"); full.width = bitmap.width; full.height = bitmap.height; const fp = full.getContext("2d")!; fp.filter = "brightness(1.45) saturate(1.05)"; fp.drawImage(bitmap, 0, 0);
    Object.assign(full.style, { transformOrigin: "0 0", width: `${width}px`, height: `${height}px` }); overlay.before(full);
    const order = seen.map((s, i) => ({ s, i })).sort((a, b) => a.s.x - a.s.y * 0.6 - (b.s.x - b.s.y * 0.6));
    const FOUND = [0.9, 2.3], WIPE = [2.55, 3.9], TILT = [4.0, 6.6];

    return async (t) => {
      const k = ease(t, 0.35, 2.4), zoom = 1 + 0.03 * clamp(t / 2.4), h = laid.map((v, i) => mix(plain[i]!, v, k)), edge = mix(-40, W + 40, ease(t, WIPE[0]!, WIPE[1]!));
      full.style.transform = `matrix3d(${[h[0], h[3], 0, h[6], h[1], h[4], 0, h[7], 0, 0, 1, 0, h[2], h[5], 0, 1].join()})`;
      stage.style.transform = ""; overlay.style.transform = "";
      // Wiped in screen space: clipping the photo itself would follow its stretch.
      const back = invert([...h, 1]), cut = (x: number, y: number) => { const w = back[6]! * x + back[7]! * y + back[8]!; return `${(back[0]! * x + back[1]! * y + back[2]!) / w}px ${(back[3]! * x + back[4]! * y + back[5]!) / w}px`; };
      full.style.clipPath = t > WIPE[1]! ? "inset(100%)" : `polygon(${cut(edge, -400)}, ${cut(W + 900, -400)}, ${cut(W + 900, H + 400)}, ${cut(edge, H + 400)})`;
      ink.clearRect(0, 0, W, H);
      const put = (x: number, y: number): [number, number] => { const w = h[6]! * x + h[7]! * y + 1; return [(h[0]! * x + h[1]! * y + h[2]!) / w, (h[3]! * x + h[4]! * y + h[5]!) / w]; };
      ink.save(); ink.beginPath(); ink.rect(edge, 0, W, H); ink.clip();
      order.forEach(({ i }, n) => {
        const on = ease(t, mix(FOUND[0]!, FOUND[1]!, n / order.length), mix(FOUND[0]!, FOUND[1]!, n / order.length) + 0.3); if (!on) return;
        const c = squares[i]!.map((p) => put(p.x, p.y)), cx = c.reduce((s, p) => s + p[0], 0) / 4, cy = c.reduce((s, p) => s + p[1], 0) / 4, grow = mix(1.22, 0.965, on);
        ink.beginPath(); c.forEach(([x, y], j) => ink[j ? "lineTo" : "moveTo"](cx + (x - cx) * grow, cy + (y - cy) * grow)); ink.closePath();
        ink.globalAlpha = on; ink.lineWidth = 4; ink.strokeStyle = THEMES.analysis.text; ink.shadowColor = "rgba(0,0,0,.6)"; ink.shadowBlur = 8; ink.stroke();
        ink.shadowBlur = 0; ink.globalAlpha = 0.35 * on * (1 - ease(t, mix(FOUND[0]!, FOUND[1]!, n / order.length) + 0.2, mix(FOUND[0]!, FOUND[1]!, n / order.length) + 0.7)); ink.fillStyle = THEMES.analysis.text; ink.fill();
      });
      ink.restore(); ink.globalAlpha = 1;
      if (t > WIPE[0]! && t < WIPE[1]!) { const g = ink.createLinearGradient(edge - 60, 0, edge + 8, 0); g.addColorStop(0, "rgba(255,244,214,0)"); g.addColorStop(0.9, "rgba(255,244,214,.55)"); g.addColorStop(1, "rgba(255,250,235,1)"); ink.fillStyle = g; ink.fillRect(edge - 60, 0, 68, H); }
      if (flat !== t < TILT[0]! + 0.55) { flat = !flat; board.show({ count: seen.length, meeples: people, scenery: true, flat }); }
      film(board, (s) => {
        const q = ease(s, TILT[0]!, TILT[1]!);
        return { x: mix(m.x, m.x + 6, q), z: mix(m.z, m.z - 2, q), azimuth: mix(-90, -58, q), elevation: mix(89.999, 25, q), distance: mix(FAR, FAR * 0.52, q), lens: 2.2 * q, fov: FOV };
      }, t, t > TILT[0]! ? 160 : 24);
    };
  },
};

/** Least-squares flat stretch (8 numbers, the ninth is 1) that takes every p to its q. */
function homography(pairs: { p: number[]; q: number[] }[]): number[] {
  const A = Array.from({ length: 8 }, () => new Float64Array(9));
  for (const { p: [x, y], q } of pairs as { p: [number, number]; q: [number, number] }[]) for (const [row, v] of [[[x, y, 1, 0, 0, 0, -x * q[0], -y * q[0]], q[0]], [[0, 0, 0, x, y, 1, -x * q[1], -y * q[1]], q[1]]] as const)
    for (let i = 0; i < 8; i++) { for (let j = 0; j < 8; j++) A[i]![j]! += row[i]! * row[j]!; A[i]![8]! += row[i]! * v; }
  for (let i = 0; i < 8; i++) {
    const best = A.slice(i).reduce((b, r, j) => (Math.abs(r[i]!) > Math.abs(A[b]![i]!) ? i + j : b), i); [A[i], A[best]] = [A[best]!, A[i]!];
    for (let r = 0; r < 8; r++) if (r !== i) { const f = A[r]![i]! / A[i]![i]!; for (let c = i; c < 9; c++) A[r]![c]! -= f * A[i]![c]!; }
  }
  return A.map((r, i) => r[8]! / r[i]!);
}
function invert(m: number[]): number[] { const e = new THREE.Matrix3().fromArray(m).invert().elements; return [...e]; }

const seek = await SHOTS[shot]!();
await seek(0); await document.fonts.ready;
window.seek = seek;
