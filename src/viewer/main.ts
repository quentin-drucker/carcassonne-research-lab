// The diorama page. With ?picture=default|close|top it draws one frame and sends it to scripts/view.ts.
import * as THREE from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { THEMES, VIEW, cssVariables } from "../design/tokens.ts";
import { ALL_TILES, DIORAMA } from "./diorama.ts";
import type { GameRecord } from "../formats/record.ts";
import { positionAt } from "./replay.ts";
import { areaOf } from "./ground.ts";
import { buildBoard, createRenderer, direction } from "./scene.ts";

document.documentElement.style.cssText = cssVariables(THEMES.reading);
const query = new URLSearchParams(location.search), picture = query.get("picture");
const send = (data: object) => fetch("/result", { method: "POST", body: JSON.stringify(data) });
if (picture) addEventListener("unhandledrejection", (e) => void send({ error: String(e.reason?.stack ?? e.reason) }));

const renderer = await createRenderer({ powerPreference: query.get("gpu") === "low-power" ? "low-power" : "high-performance" });
document.body.prepend(renderer.domElement);
/** ?game=NAME shows a recorded game from data/replays, by default as it stood before final scoring. */
async function recorded(name: string) {
  const record = (await (await fetch(new URL(`../../data/replays/${encodeURIComponent(name)}.json`, import.meta.url))).json()) as GameRecord;
  return positionAt(record, query.has("turn") ? Number(query.get("turn")) : undefined);
}
const started = performance.now(), game = query.get("game");
const board = game ? await recorded(game) : query.get("board") === "all" ? ALL_TILES : DIORAMA;
const { width, depth } = areaOf(board.tiles);
const { scene, showScenery, center, size, triangles, layMeeples } = await buildBoard(board.tiles, board.meeples, 7);
showScenery(query.get("scenery") !== "off");
const buildMs = performance.now() - started;

const perspective = new THREE.PerspectiveCamera(VIEW.camera.fieldOfView, 1, 5, 1000), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400);
let camera: THREE.PerspectiveCamera | THREE.OrthographicCamera = perspective;
const controls = new OrbitControls<THREE.PerspectiveCamera | THREE.OrthographicCamera>(camera, renderer.domElement);
controls.maxPolarAngle = 1.45; controls.minDistance = 12; controls.maxDistance = size * 6;

function show(view: string): void {
  camera = view === "top" ? flat : perspective;
  layMeeples(view === "top");
  controls.object = camera; controls.enableRotate = view !== "top";
  if (view === "top") { camera.position.copy(center).setY(150); camera.up.set(0, 0, -1); controls.target.copy(center); flat.zoom = 1; }
  else if (view === "close") { controls.target.set(3.5, 0.5, -4.6); camera.position.copy(direction(-58, 29)).multiplyScalar(46).add(controls.target); }
  else overview();
  resize(); controls.update();
}
const windowSize = () => (picture ? [1600, 1000] : [innerWidth, innerHeight]) as [number, number];
const MARGIN = 1.08;

/** The default angle, as close as it can be with every tile in view. */
function overview(): void {
  const toCamera = direction(VIEW.camera.azimuth, VIEW.camera.elevation), right = new THREE.Vector3(0, 1, 0).cross(toCamera).normalize(), up = toCamera.clone().cross(right);
  const corners = board.tiles.flatMap((t) => [-5, 5].flatMap((dx) => [-5, 5].flatMap((dz) => [0, 3].map((y) => new THREE.Vector3(t.x * 10 + dx, y, -t.y * 10 + dz))))); // Towers are about 3 high.
  const [w, h] = windowSize(), slope = Math.tan(THREE.MathUtils.degToRad(VIEW.camera.fieldOfView / 2)) / MARGIN;
  const target = center.clone();
  let far = 0;
  for (let round = 0; round < 5; round++) { // Near tiles look larger, so centering changes the distance and the other way round.
    const seen = corners.map((p) => { const q = p.clone().sub(target); return { x: q.dot(right), y: q.dot(up), near: q.dot(toCamera) }; });
    far = Math.max(...seen.map((q) => q.near + Math.max(Math.abs(q.y) / slope, Math.abs(q.x) / ((slope * w) / h))));
    const middle = (axis: "x" | "y") => { const at = seen.map((q) => q[axis] / (far - q.near)); return ((Math.min(...at) + Math.max(...at)) / 2) * far; };
    target.addScaledVector(right, middle("x")).addScaledVector(up, middle("y"));
    target.addScaledVector(toCamera, -target.y / toCamera.y); // Down to the ground along the line of sight, so orbiting turns around the board.
  }
  controls.target.copy(target); camera.position.copy(target).addScaledVector(toCamera, far);
}
function resize(): void {
  const [w, h] = windowSize(), half = (Math.max(depth, (width * h) / w) / 2) * MARGIN;
  renderer.setPixelRatio(picture ? Number(query.get("sharp") ?? 1) : Math.min(devicePixelRatio, 2)); renderer.setSize(w, h);
  perspective.aspect = w / h; perspective.updateProjectionMatrix();
  Object.assign(flat, { left: (-half * w) / h, right: (half * w) / h, top: half, bottom: -half }); flat.updateProjectionMatrix();
}
show(picture ?? "default");

if (picture) {
  const times: number[] = [], timer = new THREE.GPUTimer(renderer);
  for (let i = 0; i < 60; i++) {
    await new Promise(requestAnimationFrame);
    timer.begin(); renderer.render(scene, camera); void timer.end().then((r: { delta: number } | null) => r && times.push(r.delta));
  }
  await new Promise((r) => setTimeout(r, 200));
  renderer.render(scene, camera);
  const image = renderer.domElement.toDataURL("image/png");
  await send({ image, triangles, buildMs, gpuMs: times.sort((a, b) => a - b)[times.length >> 1] });
} else {
  document.querySelector("nav")!.hidden = false;
  document.querySelectorAll<HTMLElement>("[data-view]").forEach((b) => (b.onclick = () => show(b.dataset.view!)));
  const toggle = document.querySelector<HTMLElement>("#scenery")!;
  toggle.onclick = () => { const on = toggle.getAttribute("aria-pressed") !== "true"; showScenery(on); toggle.setAttribute("aria-pressed", String(on)); };
  addEventListener("resize", resize);
  await renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
}
