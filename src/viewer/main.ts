// The diorama page. With ?picture=default|close|top it draws one frame and sends it to scripts/view.ts.
import * as THREE from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { THEMES, VIEW, cssVariables } from "../design/tokens.ts";
import { ALL_TILES, DIORAMA } from "./diorama.ts";
import { buildBoard, createRenderer, direction } from "./scene.ts";

document.documentElement.style.cssText = cssVariables(THEMES.reading);
const query = new URLSearchParams(location.search), picture = query.get("picture");
const send = (data: object) => fetch("/result", { method: "POST", body: JSON.stringify(data) });
if (picture) addEventListener("unhandledrejection", (e) => void send({ error: String(e.reason?.stack ?? e.reason) }));

const renderer = await createRenderer({ powerPreference: query.get("gpu") === "low-power" ? "low-power" : "high-performance" });
document.body.prepend(renderer.domElement);
const board = query.get("board") === "all" ? ALL_TILES : DIORAMA;
const { scene, showScenery, center, size, triangles, layMeeples } = await buildBoard(board.tiles, board.meeples, 7);
showScenery(query.get("scenery") !== "off");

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
  else { controls.target.copy(center); camera.position.copy(direction(VIEW.camera.azimuth, VIEW.camera.elevation)).multiplyScalar(size * 2.8).add(center); }
  resize(); controls.update();
}
function resize(): void {
  const [w, h] = picture ? [1600, 1000] : [innerWidth, innerHeight], half = size * 0.38;
  renderer.setPixelRatio(picture ? 1 : Math.min(devicePixelRatio, 2)); renderer.setSize(w, h);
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
  await send({ image, triangles, gpuMs: times.sort((a, b) => a - b)[times.length >> 1] });
} else {
  document.querySelector("nav")!.hidden = false;
  document.querySelectorAll<HTMLElement>("[data-view]").forEach((b) => (b.onclick = () => show(b.dataset.view!)));
  const toggle = document.querySelector<HTMLElement>("#scenery")!;
  toggle.onclick = () => { const on = toggle.getAttribute("aria-pressed") !== "true"; showScenery(on); toggle.setAttribute("aria-pressed", String(on)); };
  addEventListener("resize", resize);
  await renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
}
