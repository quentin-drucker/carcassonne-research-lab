// The camera: drag, scroll and touch through OrbitControls, plus framing the board and smooth moves.
import * as THREE from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { MOTION, VIEW } from "../design/tokens.ts";
import { type PlacedTile, TILE } from "./layout.ts";
import { direction } from "./scene.ts";

const MARGIN = 1.08;

export class Rig {
  camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  readonly controls: OrbitControls<THREE.PerspectiveCamera | THREE.OrthographicCamera>;
  /** While true, the camera keeps the growing board in view. Ends when the user moves the camera. */
  following = true;
  private readonly perspective = new THREE.PerspectiveCamera(VIEW.camera.fieldOfView, 1, 5, 2000);
  private readonly above = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400);
  private aspect = 1;
  private updating = false;
  private tiles: readonly PlacedTile[] = [];
  private move: { start: number; length: number; from: THREE.Vector3[]; to: THREE.Vector3[]; zoom: [number, number] } | null = null;
  private readonly changed: () => void;
  /** Boards smaller than this many units across are not enlarged further, so the first tiles do not fill the screen. */
  private readonly least: number;

  constructor(canvas: HTMLCanvasElement, least: number, changed: () => void) {
    this.camera = this.perspective; this.least = least; this.changed = changed;
    this.above.up.set(0, 0, -1);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.maxPolarAngle = 1.45; this.controls.minDistance = 12; this.controls.maxDistance = 1200; this.controls.minZoom = 0.004; this.controls.maxZoom = 0.2;
    this.controls.zoomToCursor = true;
    let held = false; // A click that moves nothing does not count as moving the camera.
    this.controls.addEventListener("start", () => { held = true; });
    this.controls.addEventListener("end", () => { held = false; });
    this.controls.addEventListener("change", () => { if (held && !this.updating) { this.following = false; this.move = null; } changed(); });
  }

  get flat(): boolean { return this.camera === this.above; }

  resize(aspect: number): void {
    this.aspect = aspect; this.perspective.aspect = aspect; this.perspective.updateProjectionMatrix();
    Object.assign(this.above, { left: -aspect, right: aspect, top: 1, bottom: -1 }); this.above.updateProjectionMatrix(); // At zoom 1 it shows 2 units from top to bottom.
    if (this.following) this.fit(this.tiles, 0); else this.changed();
  }

  setFlat(flat: boolean): void {
    this.camera = flat ? this.above : this.perspective;
    this.controls.object = this.camera; this.controls.enableRotate = !flat;
    this.controls.mouseButtons.LEFT = flat ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE; this.controls.touches.ONE = flat ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
    this.fit(this.tiles, 0);
  }

  /** Brings all these tiles into view at the default angle, or from above, and follows the board from now on. */
  fit(tiles: readonly PlacedTile[], length: number = MOTION.tile): void {
    this.following = true; this.tiles = tiles;
    if (!tiles.length) return;
    const corners = tiles.flatMap((t) => [-5, 5].flatMap((dx) => [-5, 5].flatMap((dz) => [0, 3].map((y) => new THREE.Vector3(t.x * TILE + dx, y, -t.y * TILE + dz))))); // Towers are about 3 high.
    const box = new THREE.Box3().setFromPoints(corners), center = box.getCenter(new THREE.Vector3()).setY(0), size = box.getSize(new THREE.Vector3()), l = this.least / 2;
    for (const [x, z] of [[-l, -l], [l, -l], [l, l], [-l, l]] as const) corners.push(new THREE.Vector3(center.x + x, 0, center.z + z));
    if (this.flat) {
      const half = (Math.max(size.z, size.x / this.aspect, this.least) / 2) * MARGIN;
      this.go(center.clone().setY(150), center, 1 / half, length);
      return;
    }
    const toCamera = direction(VIEW.camera.azimuth, VIEW.camera.elevation), right = new THREE.Vector3(0, 1, 0).cross(toCamera).normalize(), up = toCamera.clone().cross(right);
    const slope = Math.tan(THREE.MathUtils.degToRad(VIEW.camera.fieldOfView / 2)) / MARGIN, target = center.clone();
    let far = 0;
    for (let round = 0; round < 5; round++) { // Near tiles look larger, so centering changes the distance and the other way round.
      const seen = corners.map((p) => { const q = p.clone().sub(target); return { x: q.dot(right), y: q.dot(up), near: q.dot(toCamera) }; });
      far = Math.max(...seen.map((q) => q.near + Math.max(Math.abs(q.y) / slope, Math.abs(q.x) / (slope * this.aspect))));
      const middle = (axis: "x" | "y") => { const at = seen.map((q) => q[axis] / (far - q.near)); return ((Math.min(...at) + Math.max(...at)) / 2) * far; };
      target.addScaledVector(right, middle("x")).addScaledVector(up, middle("y"));
      target.addScaledVector(toCamera, -target.y / toCamera.y); // Down to the ground along the line of sight, so orbiting turns around the board.
    }
    this.go(target.clone().addScaledVector(toCamera, far), target, 1, length);
  }

  zoom(factor: number): void {
    this.following = false;
    if (this.flat) this.go(this.camera.position.clone(), this.controls.target.clone(), this.camera.zoom * factor, MOTION.panel);
    else this.go(this.camera.position.clone().sub(this.controls.target).divideScalar(factor).add(this.controls.target), this.controls.target.clone(), 1, MOTION.panel);
  }

  turn(degrees: number): void {
    if (this.flat) return;
    this.following = false;
    this.go(this.camera.position.clone().sub(this.controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(degrees)).add(this.controls.target), this.controls.target.clone(), 1, MOTION.panel);
  }

  /** Shifts the view just enough to keep a spot in the middle part of the screen. */
  reveal(x: number, z: number): void {
    const spot = new THREE.Vector3(x, 0, z), seen = spot.clone().project(this.camera);
    if (Math.abs(seen.x) < 0.85 && Math.abs(seen.y) < 0.85) return;
    this.following = false;
    const shift = spot.sub(this.controls.target).setY(0);
    this.go(this.camera.position.clone().add(shift), this.controls.target.clone().add(shift), this.camera.zoom, MOTION.panel);
  }

  private go(position: THREE.Vector3, target: THREE.Vector3, zoom: number, length: number): void {
    const still = length === 0 || matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.move = { start: performance.now(), length: still ? 0 : length, from: [this.camera.position.clone(), this.controls.target.clone()], to: [position, target], zoom: [this.camera.zoom, zoom] };
    if (still) this.update(); else this.changed();
  }

  /** Advances a smooth move. True while it is still going. */
  update(): boolean {
    if (!this.move) return false;
    const { start, length, from, to, zoom } = this.move, t = length ? Math.min(1, (performance.now() - start) / length) : 1, k = t * t * (3 - 2 * t);
    if (t === 1) this.move = null;
    this.camera.position.lerpVectors(from[0]!, to[0]!, k); this.controls.target.lerpVectors(from[1]!, to[1]!, k);
    this.camera.zoom = zoom[0] * (zoom[1] / zoom[0]) ** k; this.camera.updateProjectionMatrix();
    this.updating = true; this.controls.update(); this.updating = false; this.changed();
    return t < 1;
  }
}
