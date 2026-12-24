// Decides which model stands where. Walls, roads, keeps, monasteries and crossings follow the tile exactly.
// Everything else is scenery: seeded, kept away from every feature boundary, and never in front of a meeple.
import { type Random, seededRandom } from "../engine/random.ts";
import { type Rotation, SIDES, type Side, type TileType, tileType } from "../engine/tiles.ts";
import { VIEW } from "../design/tokens.ts";

/** Tiles are 10 units wide. North is -z and east is +x, as in Three.js seen from above. */
export const TILE = 10;
export type Point = readonly [x: number, z: number];
export interface PlacedTile { tile: string; x: number; y: number; rotation: Rotation }
/** `segment` is the engine's number of the place it stands on, for boards that come from a game. */
export interface Meeple { x: number; z: number; player: number; lying?: boolean; segment?: number }
/** `tile` counts tiles in the order they were placed. `turn` is counterclockwise seen from above, in radians. `stretch` scales the model along its own x. */
export interface Piece { model: string; tile: number; x: number; z: number; turn: number; stretch: number; scenery: boolean }

const CORNER: Record<Side, Point> = { N: [-5, -5], E: [5, -5], S: [5, 5], W: [-5, 5] };
const OUT: Record<Side, Point> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
const next = (s: Side) => SIDES[(SIDES.indexOf(s) + 1) % 4]!;
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The bulging line that cuts one side off: up to 3 units deep in the middle. */
function cap(side: Side): Point[] {
  const [a, b, o] = [CORNER[side], CORNER[next(side)], OUT[side]];
  return Array.from({ length: 25 }, (_, k) => {
    const t = k / 24, depth = 12 * t * (1 - t);
    return [a[0] + (b[0] - a[0]) * t - o[0] * depth, a[1] + (b[1] - a[1]) * t - o[1] * depth];
  });
}

/** City ground as rings with the even-odd rule, and the wall lines along its border. On an unturned tile. */
export function cityShape(sides: readonly Side[]): { rings: Point[][]; walls: Point[][] } {
  if (sides.length === 1) return { rings: [cap(sides[0]!)], walls: [cap(sides[0]!)] };
  const first = sides.find((s) => sides.includes(next(s)));
  if (sides.length === 2 && first) {
    const ring = [CORNER[first], CORNER[next(first)], CORNER[next(next(first))]];
    return { rings: [ring], walls: [[ring[0]!, ring[2]!]] };
  }
  const walls = SIDES.filter((s) => !sides.includes(s)).map(cap);
  return { rings: [SIDES.map((s) => CORNER[s]), ...walls], walls };
}

export function inRings(rings: readonly Point[][], [x, z]: Point): boolean {
  let inside = false;
  for (const ring of rings)
    ring.forEach(([ax, az], i) => {
      const [bx, bz] = ring[(i + 1) % ring.length]!;
      if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) inside = !inside;
    });
  return inside;
}

export function toLine(p: Point, line: readonly Point[]): number {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1]!, line[i]!];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, distance(p, [a[0] + dx * t, a[1] + dz * t]));
  }
  return best;
}

const isBend = (sides: readonly Side[]) => sides.length === 2 && OUT[sides[0]!][0] + OUT[sides[1]!][0] !== 0;

export function roadLine(sides: readonly Side[]): Point[] {
  const middle = (s: Side): Point => [OUT[s][0] * 5, OUT[s][1] * 5];
  if (!isBend(sides)) return [middle(sides[0]!), sides[1] ? middle(sides[1]) : [0, 0]];
  const [a, b] = [middle(sides[0]!), middle(sides[1]!)], center: Point = [a[0] + b[0], a[1] + b[1]];
  return Array.from({ length: 17 }, (_, k) => {
    const t = (k / 16) * (Math.PI / 2);
    return [center[0] + (a[0] - center[0]) * Math.cos(t) + (b[0] - center[0]) * Math.sin(t), center[1] + (a[1] - center[1]) * Math.cos(t) + (b[1] - center[1]) * Math.sin(t)];
  });
}

const lineLength = (line: readonly Point[]) => line.slice(1).reduce((sum, p, i) => sum + distance(line[i]!, p), 0);

/** Point at a distance along a line. */
function along(line: readonly Point[], target: number): Point {
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1]!, line[i]!], length = distance(a, b);
    if (target <= length || i === line.length - 1) return [a[0] + ((b[0] - a[0]) * target) / length, a[1] + ((b[1] - a[1]) * target) / length];
    target -= length;
  }
  return line[0]!;
}

export const isCrossing = (tile: TileType) => tile.roads.length > 1;

/** Turns a point on an unturned tile into board coordinates. */
export function toBoard(tile: PlacedTile, [x, z]: Point): Point {
  for (let i = 0; i < tile.rotation; i++) [x, z] = [-z, x];
  return [tile.x * TILE + x, -tile.y * TILE + z];
}

/** All pieces of one tile, before scenery that would hide a meeple is taken away. */
function tilePieces(placed: PlacedTile, seed: number, index = 0): Piece[] {
  const tile = tileType(placed.tile);
  const random = seededRandom(seed, `scenery ${placed.x} ${placed.y}`);
  const pieces: Piece[] = [];
  const put = (model: string, p: Point, turn = 0, stretch = 1, scenery = false) => {
    const [x, z] = toBoard(placed, p);
    pieces.push({ model, tile: index, x, z, turn: turn - (placed.rotation * Math.PI) / 2, stretch, scenery });
  };
  const cities = tile.cities.map((c) => cityShape(c.sides));
  const roads = tile.roads.map((r) => roadLine(r.sides));

  for (const { sides } of tile.roads) {
    if (isBend(sides)) {
      const corner: Point = [OUT[sides[0]!][0] + OUT[sides[1]!][0], OUT[sides[0]!][1] + OUT[sides[1]!][1]];
      // The bend model runs around a southwest corner.
      put("road-bend", [corner[0] * 5, corner[1] * 5], Math.atan2(-corner[1], corner[0]) + (3 * Math.PI) / 4);
    } else for (const side of sides) {
      const [ox, oz] = OUT[side], inCity = cities.some((c) => inRings(c.rings, [0, 0])) && sides.length === 1;
      put("road", [ox * 5, oz * 5], Math.atan2(oz, -ox), inCity ? 0.68 : 1); // A road into a city ends inside the gate.
    }
  }
  if (isCrossing(tile)) put("crossing", [0, 0], random() * 6);
  if (tile.monastery) put("monastery", [0, 0.35]);

  tile.cities.forEach((city, c) => {
    const { rings, walls } = cities[c]!;
    for (const line of walls) {
      const length = lineLength(line);
      // The front of every wall piece faces the field. Walls run so that the field is on their right.
      const [a, b] = [along(line, length / 2 - 0.1), along(line, length / 2 + 0.1)];
      const front: Point = [(a[0] + b[0]) / 2 - (b[1] - a[1]) * 3, (a[1] + b[1]) / 2 + (b[0] - a[0]) * 3];
      const path = inRings(rings, front) ? [...line].reverse() : line;
      const gate = roads.some((r) => r.some((p, i) => i > 0 && inRings(rings, p) !== inRings(rings, r[i - 1]!)) && toLine(along(path, length / 2), r) < 0.1);
      const piece = (model: string, from: number, to: number, stretch = 1) => {
        const [p, q] = [along(path, from), along(path, to)];
        put(model, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], Math.atan2(-(q[1] - p[1]), q[0] - p[0]), stretch);
      };
      const middle = length / 2, half = gate ? 1.12 : 0.36;
      if (gate) piece("gate", middle - 1, middle + 1);
      else put("tower", along(path, middle), random() * 6);
      for (const end of [0, length]) put("tower", along(path, end));
      for (const [from, to] of [[0.36, middle - half], [middle + half, length - 0.36]] as const) {
        const n = Math.round((to - from) / 0.92), step = (to - from) / n;
        for (let k = 0; k < n; k++) piece(random() < 0.5 ? "wall-1" : "wall-2", from + k * step, from + (k + 1) * step, (step + 0.02) / 0.92);
      }
    }
    // A corner city has its wall through the middle of the tile, so its keep stands back toward the corner.
    const back = city.sides.length === 2 ? city.sides.find((s) => city.sides.includes(next(s))) : undefined;
    const keep: Point = back ? [CORNER[next(back)][0] * 0.42, CORNER[next(back)][1] * 0.42] : [0, 0];
    if (city.pennants) put("keep", keep);
    const homes: Point[] = [];
    for (let tries = 0; tries < 700; tries++) {
      const p = within(random, 3.95);
      if (!inRings(rings, p) || walls.some((w) => toLine(p, w) < 1.12)) continue;
      if (city.pennants && distance(p, keep) < 2.1) continue;
      if (walls.some((w) => distance(p, along(w, lineLength(w) / 2)) < 1.75)) continue; // Clear of the tower or gate.
      if (homes.some((h) => distance(h, p) < 1.95)) continue;
      homes.push(p);
      put(random() < 0.6 ? "house" : "cottage", p, (Math.floor(random() * 4) * Math.PI) / 2 + (random() - 0.5) * 0.3, 1, true);
    }
  });

  /** Room for something of this radius in a field. */
  const free = (p: Point, r: number) =>
    Math.max(Math.abs(p[0]), Math.abs(p[1])) < 4.95 - r &&
    cities.every((c) => !inRings(c.rings, p) && c.walls.every((w) => toLine(p, w) > r + 0.45)) &&
    roads.every((line) => toLine(p, line) > r + 0.55) &&
    !(tile.monastery && Math.hypot(...p) < 2.35 + r) && !(isCrossing(tile) && Math.hypot(...p) < 1.1 + r);
  const taken: [Point, number][] = [];
  const open = (p: Point, r: number) => free(p, r) && taken.every(([q, s]) => distance(p, q) > r + s);
  const grow = (model: string, p: Point, r: number, turn = random() * 6.28) => { taken.push([p, r]); put(model, p, turn, 1, true); };

  if (random() < 0.55) for (let tries = 0; tries < 80; tries++) { // One plot, with a fence and a hedge along its long sides.
    const p = within(random, 3.3), up = random() < 0.5, spin = (x: number, z: number): Point => (up ? [p[0] + z, p[1] + x] : [p[0] + x, p[1] + z]);
    if (![-1.5, -0.75, 0, 0.75, 1.5].every((x) => [-1.2, 0, 1.2].every((z) => free(spin(x, z), 0.1)))) continue;
    const turn = up ? -Math.PI / 2 : 0;
    put("crops", p, turn, 1, true);
    for (const x of [-0.6, 0.6]) { put("fence", spin(x, 1), turn, 1, true); put("hedge", spin(x, -1.05), turn, 1, true); }
    for (const x of [-0.9, 0, 0.9]) taken.push([spin(x, 0), 1.25]);
    break;
  }
  const kinds = [["tree", 0.55], ["tree", 0.55], ["tree-small", 0.4], ["tree-tall", 0.35], ["bush", 0.35], ["bush", 0.35]] as const;
  for (let groves = 0; groves < 5; groves++) {
    const middle = within(random, 4.6);
    for (let tries = 0, found = 0; tries < 14 && found < 4; tries++) {
      const [model, r] = kinds[Math.floor(random() * kinds.length)]!;
      const p: Point = [middle[0] + (random() - 0.5) * 2.6, middle[1] + (random() - 0.5) * 2.6];
      if (open(p, r)) { grow(model, p, r * 0.85); found++; }
    }
  }
  for (let k = 0; k < 90; k++) {
    const p = within(random, 4.9);
    if (open(p, 0.03)) put("tuft", p, random() * 6.28, 0.8 + random() * 0.6, true);
  }
  return pieces;
}

/** How much room each fixed model needs around its middle. Roads need none. */
const ROOM: Record<string, number> = { tower: 0.45, "wall-1": 0.4, "wall-2": 0.4, gate: 1.1, keep: 1.5, monastery: 2.3, crossing: 1.1 };
/** One spot in each half-side, numbered like the ports in the tile data. */
const PORT: readonly Point[] = [[-2.5, -4.9], [2.5, -4.9], [4.9, -2.5], [4.9, 2.5], [2.5, 4.9], [-2.5, 4.9], [-4.9, 2.5], [-4.9, -2.5]];
const GRID = Array.from({ length: 50 }, (_, i) => i / 5 - 4.9);

/** Every grid spot of one field: all that can be reached from its half-sides without crossing a wall or a road. */
export function fieldSpots(tile: TileType, field: number): Point[] {
  const cities = tile.cities.map((c) => cityShape(c.sides).rings), roads = tile.roads.map((r) => roadLine(r.sides));
  const index = ([x, z]: Point) => Math.round((z + 4.9) * 5) * 50 + Math.round((x + 4.9) * 5);
  const reached = new Set<number>(), queue = tile.fields[field]!.ports.map((p) => index(PORT[p]!));
  while (queue.length) {
    const i = queue.pop()!, p: Point = [GRID[i % 50]!, GRID[Math.floor(i / 50)]!];
    if (reached.has(i) || cities.some((c) => inRings(c, p)) || roads.some((r) => toLine(p, r) < 0.4)) continue;
    reached.add(i);
    if (i % 50) queue.push(i - 1);
    if (i % 50 < 49) queue.push(i + 1);
    if (i >= 50) queue.push(i - 50);
    if (i < 2450) queue.push(i + 50);
  }
  return [...reached].map((i) => [GRID[i % 50]!, GRID[Math.floor(i / 50)]!]);
}

const spots = new Map<string, Point>();

/** Where a meeple stands on an unturned tile: the roomiest spot of its city, road or field. */
function roomiest(tile: TileType, segment: string): Point {
  const key = `${tile.id} ${segment}`, known = spots.get(key);
  if (known) return known;
  const n = Number(segment[1]), kind = segment[0];
  const road = kind === "r" ? roadLine(tile.roads[n]!.sides) : undefined;
  const candidates = road ? Array.from({ length: 41 }, (_, k) => along(road, (lineLength(road) * k) / 40)).filter((p) => !tile.cities.some((c) => inRings(cityShape(c.sides).rings, p)))
    : kind === "f" ? fieldSpots(tile, n)
    : GRID.flatMap((z) => GRID.map((x): Point => [x, z])).filter((p) => inRings(cityShape(tile.cities[n]!.sides).rings, p));
  const solid = tilePieces({ tile: tile.id, x: 0, y: 0, rotation: 0 }, 0).filter((p) => !p.scenery && p.model in ROOM);
  const others = kind === "f" ? tile.roads.map((r) => roadLine(r.sides)) : [];
  const room = (p: Point) => Math.min(5 - Math.max(Math.abs(p[0]), Math.abs(p[1])), ...solid.map((s) => distance(p, [s.x, s.z]) - ROOM[s.model]!), ...others.map((r) => toLine(p, r) - 0.45));
  // Rounded, so that equally roomy spots go to the one nearest the middle.
  const value = (p: Point) => Math.round(room(p) * 4) - Math.hypot(...p) / 20;
  const best = candidates.reduce((a, b) => (value(b) > value(a) ? b : a));
  spots.set(key, best);
  return best;
}

/** A meeple on a segment such as c0, r1, f0 or m. Meeples on fields lie down. */
export function meepleSpot(placed: PlacedTile, segment: string, player: number): Meeple {
  if (segment === "m") { // In the yard, on the side the camera looks from.
    const angle = (VIEW.camera.azimuth * Math.PI) / 180, [x, z] = toBoard(placed, [0, 0]);
    return { x: x + 3.05 * Math.cos(angle), z: z - 3.05 * Math.sin(angle), player };
  }
  const [x, z] = toBoard(placed, roomiest(tileType(placed.tile), segment));
  return { x, z, player, ...(segment[0] === "f" && { lying: true }) };
}

const within = (random: Random, reach: number): Point => [(random() * 2 - 1) * reach, (random() * 2 - 1) * reach];

const known = new Map<string, Piece[]>();
/** Pieces are worked out once per placed tile, so a growing board keeps the very same ones. */
function piecesOf(t: PlacedTile, seed: number, i: number): Piece[] {
  const key = [t.tile, t.x, t.y, t.rotation, seed, i].join();
  if (!known.has(key)) known.set(key, tilePieces(t, seed, i));
  return known.get(key)!;
}

/** Every piece on the board, in the order the tiles were placed. Neighboring tiles share the towers on their corners. */
export function layout(tiles: readonly PlacedTile[], seed: number): Piece[] {
  const towers = new Set<string>();
  return tiles.flatMap((t, i) => piecesOf(t, seed, i)).filter((p) => {
    if (p.model !== "tower") return true;
    const key = `${Math.round(p.x * 10)},${Math.round(p.z * 10)}`;
    return !towers.has(key) && towers.add(key);
  });
}

/** The pieces that stand when only the first `count` tiles are placed, without scenery that would hide a meeple. */
export function standing(pieces: readonly Piece[], count: number, meeples: readonly Meeple[]): Piece[] {
  const angle = (VIEW.camera.azimuth * Math.PI) / 180, toCamera: Point = [Math.cos(angle), -Math.sin(angle)];
  const hides = (p: Piece) => p.scenery && p.model !== "tuft" && meeples.some((m) => {
    const [dx, dz] = [p.x - m.x, p.z - m.z];
    const toward = dx * toCamera[0] + dz * toCamera[1], aside = Math.abs(dx * toCamera[1] - dz * toCamera[0]);
    return Math.hypot(dx, dz) < 1.65 || (toward > 0 && toward < 3.4 && aside < 1.5);
  });
  return pieces.filter((p) => p.tile < count && !hides(p));
}

/** Which city, road, field or monastery a spot on the board belongs to. Roads are a little wider than they look, so they are easy to hit. */
export function segmentAt(placed: PlacedTile, [bx, bz]: Point): string {
  const tile = tileType(placed.tile);
  let p: Point = [bx - placed.x * TILE, bz + placed.y * TILE];
  for (let i = 0; i < placed.rotation; i++) p = [p[1], -p[0]];
  if (tile.monastery && Math.hypot(...p) < 2.3) return "m";
  const city = tile.cities.findIndex((c) => inRings(cityShape(c.sides).rings, p));
  if (city >= 0) return `c${city}`;
  const nearest = (distances: number[]) => distances.indexOf(Math.min(...distances));
  const roads = tile.roads.map((r) => toLine(p, roadLine(r.sides)));
  if (Math.min(...roads) < 0.75) return `r${nearest(roads)}`;
  return `f${nearest(tile.fields.map((_, i) => Math.min(...fieldSpots(tile, i).map((q) => distance(p, q)))))}`;
}
