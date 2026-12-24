// Paints the ground of the board: grass, city floors, a yard around the monastery, and the contact shade of everything on it (D-009).
import * as THREE from "three/webgpu";
import { TERRAIN } from "../design/tokens.ts";
import { type Random, seededRandom } from "../engine/random.ts";
import { tileType } from "../engine/tiles.ts";
import { type Piece, type PlacedTile, type Point, TILE, cityShape, fieldSpots, roadLine, toBoard } from "./layout.ts";

export interface Area { x: number; z: number; width: number; depth: number }

export function areaOf(tiles: readonly PlacedTile[]): Area {
  const xs = tiles.map((t) => t.x * TILE), zs = tiles.map((t) => -t.y * TILE);
  const [x, z] = [Math.min(...xs) - TILE / 2, Math.min(...zs) - TILE / 2];
  return { x, z, width: Math.max(...xs) + TILE / 2 - x, depth: Math.max(...zs) + TILE / 2 - z };
}

function layer(area: Area, scale: number, canvas = document.createElement("canvas")): [HTMLCanvasElement, CanvasRenderingContext2D] {
  canvas.width = area.width * scale; canvas.height = area.depth * scale;
  const c = canvas.getContext("2d")!;
  c.scale(scale, scale); c.translate(-area.x, -area.z);
  return [canvas, c];
}

/** The pattern repeats after this many units, which is four tiles. */
const REPEAT = 4 * TILE, EDGE = 2;
const SHEET: Area = { x: -EDGE, z: -EDGE, width: REPEAT + 2 * EDGE, depth: REPEAT + 2 * EDGE };

/** Picks random spots and paints each, again beyond the opposite edge if it is near one, so that the sheet repeats without a seam. */
function scatter(random: Random, count: number, pick: () => (x: number, z: number) => void): void {
  const copies = (v: number) => [v, ...(v < EDGE ? [v + REPEAT] : v > REPEAT - EDGE ? [v - REPEAT] : [])];
  for (let i = 0; i < count; i++) {
    const x = random() * REPEAT, z = random() * REPEAT, paint = pick();
    for (const a of copies(x)) for (const b of copies(z)) paint(a, b);
  }
}

/** Soft spots of the given colors, drawn once and blurred together. */
function mottle(c: CanvasRenderingContext2D, random: Random, colors: string[], perUnit: number, size: number, alpha: number, blur: number, scale: number): void {
  const [canvas, d] = layer(SHEET, scale / 2);
  scatter(random, REPEAT * REPEAT * perUnit, () => {
    const strength = alpha * random(), color = colors[Math.floor(random() * colors.length)]!, r = size * (0.3 + random() ** 2), turn = random() * 3;
    return (x, z) => { d.globalAlpha = strength; d.fillStyle = color; d.beginPath(); d.ellipse(x, z, r, r * 0.7, turn, 0, 7); d.fill(); };
  });
  c.save(); c.filter = `blur(${blur * scale}px)`; c.drawImage(canvas, SHEET.x, SHEET.z, SHEET.width, SHEET.depth); c.restore();
}

function grassSheet(scale: number): HTMLCanvasElement {
  const random = seededRandom(1, "ground"), [canvas, c] = layer(SHEET, scale);
  c.fillStyle = TERRAIN.grass; c.fillRect(SHEET.x, SHEET.z, SHEET.width, SHEET.depth);
  mottle(c, random, [TERRAIN.grassLight, TERRAIN.treeLight, TERRAIN.tree], 3, 1.1, 0.35, 0.25, scale);
  c.lineWidth = 0.018; c.globalAlpha = 0.28; // Short brush strokes, so the grass is not smooth up close.
  scatter(random, REPEAT * REPEAT * 45, () => {
    const color = random() < 0.55 ? TERRAIN.grassLight : TERRAIN.tree, dx = (random() - 0.5) * 0.06, dz = -0.05 - random() * 0.07;
    return (x, z) => { c.strokeStyle = color; c.beginPath(); c.moveTo(x, z); c.lineTo(x + dx, z + dz); c.stroke(); };
  });
  return canvas;
}

function pavingSheet(scale: number): HTMLCanvasElement {
  const random = seededRandom(1, "paving"), [canvas, f] = layer(SHEET, scale);
  f.fillStyle = TERRAIN.cityFloor; f.fillRect(SHEET.x, SHEET.z, SHEET.width, SHEET.depth);
  mottle(f, random, [TERRAIN.road, TERRAIN.soil, TERRAIN.stone], 3, 0.8, 0.3, 0.2, scale);
  f.strokeStyle = TERRAIN.soil; f.lineWidth = 0.014;
  scatter(random, REPEAT * REPEAT * 30, () => { // Worn paving stones.
    const alpha = 0.16 + random() * 0.22, color = random() < 0.6 ? TERRAIN.road : TERRAIN.stone, a = 0.06 + random() * 0.05, b = 0.05 + random() * 0.03, turn = random() * 3;
    return (x, z) => { f.globalAlpha = alpha; f.fillStyle = color; f.beginPath(); f.ellipse(x, z, a, b, turn, 0, 7); f.fill(); f.stroke(); };
  });
  return canvas;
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

/** Models without contact shade. */
export const FLAT = new Set(["road", "road-bend", "crops", "tuft", "crossing"]);
/** How far beyond a tile its neighbors' models still shade it. */
export const REACH = 3;

/** Paints tiles one at a time. The pattern depends only on the place on the board, so neighbors always match. */
export function groundPainter(models: ReadonlyMap<string, THREE.BufferGeometry>, scale: number): (tile: PlacedTile, pieces: readonly Piece[], onto?: THREE.CanvasTexture) => THREE.CanvasTexture {
  const grass = grassSheet(scale), paving = pavingSheet(scale), outlines = new Map<string, HTMLCanvasElement>();
  return (t, pieces, onto) => {
    const area = areaOf([t]), [canvas, c] = layer(area, scale, onto?.image as HTMLCanvasElement | undefined);
    const wrap = (v: number) => ((v % REPEAT) + REPEAT) % REPEAT;
    const lay = (sheet: HTMLCanvasElement) => c.drawImage(sheet, (wrap(Math.round(t.x) * TILE) + EDGE) * scale, (wrap(Math.round(-t.y) * TILE) + EDGE) * scale, TILE * scale, TILE * scale, area.x, area.z, TILE, TILE);
    lay(grass);
    const type = tileType(t.tile);
    for (const city of type.cities) { c.save(); trace(c, t, cityShape(city.sides).rings); c.clip("evenodd"); lay(paving); c.restore(); }
    if (type.monastery) { c.save(); c.beginPath(); c.ellipse(...toBoard(t, [0, 0.1]), 2.3, 2.1, 0, 0, 7); c.clip(); lay(paving); c.restore(); }

    const around = { x: area.x - REACH, z: area.z - REACH, width: TILE + 2 * REACH, depth: TILE + 2 * REACH };
    const [feet, s] = layer(around, scale / 2);
    for (const p of pieces) {
      if (FLAT.has(p.model) || Math.abs(p.x - t.x * TILE) > TILE / 2 + REACH || Math.abs(p.z + t.y * TILE) > TILE / 2 + REACH) continue;
      if (!outlines.has(p.model)) outlines.set(p.model, footprint(models.get(p.model)!, scale / 2));
      s.save(); s.translate(p.x, p.z); s.rotate(-p.turn); s.scale(p.stretch, 1); s.drawImage(outlines.get(p.model)!, -4, -4, 8, 8); s.restore();
    }
    s.globalCompositeOperation = "source-in"; s.fillStyle = TERRAIN.soil; s.fillRect(around.x, around.z, around.width, around.depth);
    c.globalCompositeOperation = "multiply";
    for (const [blur, alpha] of [[0.35, 0.6], [0.1, 0.6]] as const) { c.filter = `blur(${blur * scale}px)`; c.globalAlpha = alpha; c.drawImage(feet, around.x, around.z, around.width, around.depth); }

    if (onto) { onto.needsUpdate = true; return onto; }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
    return texture;
  };
}

/** A small drawing of one tile, for the panel beside the board. */
export function tilePicture(tile: string, rotation: PlacedTile["rotation"]): HTMLCanvasElement {
  const t: PlacedTile = { tile, x: 0, y: 0, rotation }, type = tileType(tile), [canvas, c] = layer(areaOf([t]), 16);
  c.fillStyle = TERRAIN.grass; c.fillRect(-5, -5, 10, 10); c.lineJoin = "round";
  for (const [width, color] of [[1.5, TERRAIN.soil], [1.05, TERRAIN.road]] as const) for (const { sides } of type.roads) { c.lineWidth = width; c.strokeStyle = color; c.beginPath(); roadLine(sides).forEach((p) => c.lineTo(...toBoard(t, p))); c.stroke(); }
  for (const { sides, pennants } of type.cities) {
    const { rings, walls } = cityShape(sides);
    trace(c, t, rings); c.fillStyle = TERRAIN.cityFloor; c.fill("evenodd");
    c.lineWidth = 0.55; c.strokeStyle = TERRAIN.timber; for (const w of walls) { c.beginPath(); w.forEach((p) => c.lineTo(...toBoard(t, p))); c.stroke(); }
    if (pennants) { const spots = rings[0]!, m = sides.length === 2 && walls.length === 1 ? spots.reduce((a, p) => [a[0] + p[0] / 3, a[1] + p[1] / 3] as const, [0, 0] as Point) : [0, 0] as Point, [x, z] = toBoard(t, m); c.fillStyle = TERRAIN.roof; c.beginPath(); c.moveTo(x - 0.9, z - 1); c.lineTo(x + 0.9, z - 1); c.lineTo(x + 0.9, z + 0.3); c.lineTo(x, z + 1.2); c.lineTo(x - 0.9, z + 0.3); c.fill(); }
  }
  if (type.roads.length > 1) { c.fillStyle = TERRAIN.soil; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); }
  if (type.monastery) { c.fillStyle = TERRAIN.roof; c.strokeStyle = TERRAIN.stone; c.lineWidth = 0.5; c.beginPath(); c.moveTo(0, -2.2); c.lineTo(1.8, -0.4); c.lineTo(1.8, 1.8); c.lineTo(-1.8, 1.8); c.lineTo(-1.8, -0.4); c.closePath(); c.fill(); c.stroke(); }
  return canvas;
}

/** One city, road, field or monastery yard as a flat shape in one color, clear everywhere else. */
export function featureMask(t: PlacedTile, segment: string, color: string): THREE.CanvasTexture {
  const [canvas, c] = layer(areaOf([t]), 32), type = tileType(t.tile), n = Number(segment[1]);
  const line = (sides: Parameters<typeof roadLine>[0]) => { c.lineWidth = 1.15; c.beginPath(); roadLine(sides).forEach((p) => c.lineTo(...toBoard(t, p))); c.stroke(); };
  c.fillStyle = c.strokeStyle = color;
  if (segment === "m") { c.beginPath(); c.ellipse(...toBoard(t, [0, 0.1]), 2.3, 2.1, 0, 0, 7); c.fill(); }
  else if (segment[0] === "c") { trace(c, t, cityShape(type.cities[n]!.sides).rings); c.fill("evenodd"); }
  else {
    if (segment[0] === "r") line(type.roads[n]!.sides);
    else for (const spot of fieldSpots(type, n)) { const [x, z] = toBoard(t, spot); c.fillRect(x - 0.2, z - 0.2, 0.4, 0.4); }
    c.globalCompositeOperation = "destination-out"; // Grid spots are coarse, so walls and roads cut the exact edge.
    for (const city of type.cities) { trace(c, t, cityShape(city.sides).rings); c.fill("evenodd"); }
    if (segment[0] === "f") { type.roads.forEach((r) => line(r.sides)); if (type.monastery) { c.beginPath(); c.ellipse(...toBoard(t, [0, 0.1]), 2.3, 2.1, 0, 0, 7); c.fill(); } }
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
