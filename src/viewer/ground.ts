// Paints the ground of the board: grass, city floors, a yard around the monastery, and the contact shade of everything on it (D-009).
import * as THREE from "three/webgpu";
import { TERRAIN } from "../design/tokens.ts";
import { type Random, seededRandom } from "../engine/random.ts";
import { tileType } from "../engine/tiles.ts";
import { type Piece, type PlacedTile, type Point, TILE, cityShape, toBoard } from "./layout.ts";

/** Pixels per unit for a small board. Larger boards share the same picture size. */
const SHARPNESS = 128, LARGEST = 4096;

export interface Area { x: number; z: number; width: number; depth: number }

export function areaOf(tiles: readonly PlacedTile[]): Area {
  const xs = tiles.map((t) => t.x * TILE), zs = tiles.map((t) => -t.y * TILE);
  const [x, z] = [Math.min(...xs) - TILE / 2, Math.min(...zs) - TILE / 2];
  return { x, z, width: Math.max(...xs) + TILE / 2 - x, depth: Math.max(...zs) + TILE / 2 - z };
}

function layer(area: Area, scale: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = area.width * scale; canvas.height = area.depth * scale;
  const c = canvas.getContext("2d")!;
  c.scale(scale, scale); c.translate(-area.x, -area.z);
  return [canvas, c];
}

/** Soft spots of the given colors, drawn once and blurred together. */
function mottle(c: CanvasRenderingContext2D, area: Area, random: Random, colors: string[], perUnit: number, size: number, alpha: number, blur: number, scale: number): void {
  const [canvas, d] = layer(area, scale / 2);
  for (let i = 0; i < area.width * area.depth * perUnit; i++) {
    d.globalAlpha = alpha * random(); d.fillStyle = colors[Math.floor(random() * colors.length)]!;
    const r = size * (0.3 + random() ** 2);
    d.beginPath(); d.ellipse(area.x + random() * area.width, area.z + random() * area.depth, r, r * 0.7, random() * 3, 0, 7); d.fill();
  }
  c.save(); c.filter = `blur(${blur * scale}px)`; c.drawImage(canvas, area.x, area.z, area.width, area.depth); c.restore();
}

const trace = (c: CanvasRenderingContext2D, tile: PlacedTile, rings: readonly Point[][]) => {
  c.beginPath();
  for (const ring of rings) { ring.forEach((p, i) => (i ? c.lineTo(...toBoard(tile, p)) : c.moveTo(...toBoard(tile, p)))); c.closePath(); }
};

/** The outline of a model near the ground, as a picture 8 units wide. */
function footprint(geometry: THREE.BufferGeometry, scale: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 8 * scale;
  const c = canvas.getContext("2d")!; c.scale(scale, scale); c.translate(4, 4); c.beginPath();
  const p = geometry.getAttribute("position"), index = geometry.getIndex()!;
  for (let i = 0; i < index.count; i += 3) {
    const v = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (Math.min(...v.map((j) => p.getY(j))) > 0.3) continue;
    v.forEach((j, k) => (k ? c.lineTo(p.getX(j), p.getZ(j)) : c.moveTo(p.getX(j), p.getZ(j))));
  }
  c.fill("nonzero");
  return canvas;
}

const FLAT = new Set(["road", "road-bend", "crops", "tuft", "crossing"]);

export function paintGround(tiles: readonly PlacedTile[], pieces: readonly Piece[], models: ReadonlyMap<string, THREE.BufferGeometry>, area: Area): THREE.CanvasTexture {
  const scale = Math.min(SHARPNESS, LARGEST / Math.max(area.width, area.depth));
  const random = seededRandom(1, "ground");
  const [canvas, c] = layer(area, scale);
  c.fillStyle = TERRAIN.grass; c.fillRect(area.x, area.z, area.width, area.depth);
  mottle(c, area, random, [TERRAIN.grassLight, TERRAIN.treeLight, TERRAIN.tree], 3, 1.1, 0.35, 0.25, scale);
  c.lineWidth = 0.018; // Short brush strokes, so the grass is not smooth up close.
  for (let i = 0; i < area.width * area.depth * 45; i++) {
    const [x, z] = [area.x + random() * area.width, area.z + random() * area.depth];
    c.globalAlpha = 0.28; c.strokeStyle = random() < 0.55 ? TERRAIN.grassLight : TERRAIN.tree;
    c.beginPath(); c.moveTo(x, z); c.lineTo(x + (random() - 0.5) * 0.06, z - 0.05 - random() * 0.07); c.stroke();
  }
  c.globalAlpha = 1;

  // Trodden ground: city floors and the monastery yard, on their own layer so the paving stays inside them.
  const [floor, f] = layer(area, scale);
  f.fillStyle = TERRAIN.cityFloor;
  for (const t of tiles) {
    const type = tileType(t.tile);
    for (const city of type.cities) { trace(f, t, cityShape(city.sides).rings); f.fill("evenodd"); }
    if (type.monastery) { f.beginPath(); f.ellipse(...toBoard(t, [0, 0.1]), 2.3, 2.1, 0, 0, 7); f.fill(); }
  }
  f.globalCompositeOperation = "source-atop";
  mottle(f, area, random, [TERRAIN.road, TERRAIN.soil, TERRAIN.stone], 3, 0.8, 0.3, 0.2, scale);
  for (let i = 0; i < area.width * area.depth * 30; i++) { // Worn paving stones.
    f.globalAlpha = 0.16 + random() * 0.22; f.fillStyle = random() < 0.6 ? TERRAIN.road : TERRAIN.stone; f.strokeStyle = TERRAIN.soil; f.lineWidth = 0.014;
    f.beginPath(); f.ellipse(area.x + random() * area.width, area.z + random() * area.depth, 0.06 + random() * 0.05, 0.05 + random() * 0.03, random() * 3, 0, 7); f.fill(); f.stroke();
  }
  c.drawImage(floor, area.x, area.z, area.width, area.depth);

  const [feet, s] = layer(area, scale / 2);
  const outlines = new Map<string, HTMLCanvasElement>();
  for (const p of pieces) {
    if (FLAT.has(p.model)) continue;
    if (!outlines.has(p.model)) outlines.set(p.model, footprint(models.get(p.model)!, scale / 2));
    s.save(); s.translate(p.x, p.z); s.rotate(-p.turn); s.scale(p.stretch, 1); s.drawImage(outlines.get(p.model)!, -4, -4, 8, 8); s.restore();
  }
  s.globalCompositeOperation = "source-in"; s.fillStyle = TERRAIN.soil; s.fillRect(area.x, area.z, area.width, area.depth);
  c.globalCompositeOperation = "multiply";
  for (const [blur, alpha] of [[0.35, 0.6], [0.1, 0.6]] as const) { c.filter = `blur(${blur * scale}px)`; c.globalAlpha = alpha; c.drawImage(feet, area.x, area.z, area.width, area.depth); }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  return texture;
}
