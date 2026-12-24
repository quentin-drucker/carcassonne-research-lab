// Builds the 3D board from placed tiles and meeples.
import * as THREE from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { PLAYERS, TERRAIN, THEMES, type TableKind, VIEW } from "../design/tokens.ts";
import { segments, tileType } from "../engine/tiles.ts";
import { type Area, FLAT, REACH, areaOf, featureMask, groundPainter, tilePicture } from "./ground.ts";
import { type Room, furnish } from "./room.ts";
import { type Meeple, type Piece, type PlacedTile, TILE, layout, segmentAt, standing } from "./layout.ts";

/** Direction toward something seen at this azimuth and elevation, in degrees. */
export function direction(azimuth: number, elevation: number): THREE.Vector3 {
  const [a, e] = [THREE.MathUtils.degToRad(azimuth), THREE.MathUtils.degToRad(elevation)];
  return new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), -Math.sin(a) * Math.cos(e));
}

export async function createRenderer(options: ConstructorParameters<typeof THREE.WebGPURenderer>[0]): Promise<THREE.WebGPURenderer> {
  const renderer = new THREE.WebGPURenderer({ antialias: true, ...options });
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = VIEW.exposure;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  await renderer.init();
  return renderer;
}

const MODELS = ["bush", "cottage", "crops", "crossing", "fence", "gate", "hedge", "house", "keep", "meeple", "monastery", "road", "road-bend", "tower", "tree", "tree-small", "tree-tall", "tuft", "wall-1", "wall-2"];

async function loadModels(names: Iterable<string>): Promise<Map<string, THREE.BufferGeometry>> {
  const loader = new GLTFLoader();
  return new Map(await Promise.all([...new Set(names)].map(async (name): Promise<[string, THREE.BufferGeometry]> => {
    let geometry: THREE.BufferGeometry | undefined;
    (await loader.loadAsync(new URL(`../../assets/models/${name}.glb`, import.meta.url).href)).scene.traverse((o) => { if (o instanceof THREE.Mesh) geometry = o.geometry; });
    return [name, geometry!];
  })));
}

/** The block under every tile, slightly smaller than the tile so that a fine line shows where tiles meet. */
const slab = new THREE.BoxGeometry(TILE - 0.03, 0.75, TILE - 0.03).translate(0, -0.375, 0);

/** Half the height of a meeple. Lying ones are moved this far, so that their middle is on their spot. */
const HALF_MEEPLE = 0.85;
/** How far above the board a new tile appears. */
const DROP = 5;

export interface View { count: number; meeples: readonly Meeple[]; scenery: boolean; /** Seen from straight above, where a standing meeple is only a thin bar. */ flat: boolean; /** Kept free of scenery like the meeples, so they can be seen and chosen. */ spots?: readonly Meeple[] }

/** Something a player can choose: a free place for the tile, or a spot for a meeple. */
export type Offer = { x: number; y: number } | { segment: number };

export interface BoardScene {
  scene: THREE.Scene;
  /** Changes which tiles the board is made of. Tiles that stay keep their look. Call show() next. */
  use(tiles: readonly PlacedTile[]): void;
  /** Marks free places on the table, and spots for a meeple as see-through figures. The chosen one is solid. */
  offer(places: readonly { x: number; y: number }[], spots: readonly Meeple[], chosen: number | null, color: string): void;
  /** Shows a move that nobody has made: the framed tile and its meeple, seen through, on a free place. */
  suggest(move: { tile: PlacedTile; meeple: Meeple | null } | null, color?: string): void;
  /** What is offered under a ray, or null. */
  pickOffer(ray: THREE.Raycaster): Offer | null;
  /** Shows the first `count` tiles. The result depends only on the view, not on what was shown before. */
  show(view: View): void;
  /** Lets the newest tile come down and fade in, from 0 (above the board and clear) to 1 (in place). */
  arrive(progress: number): void;
  /** Turns the newest tile clockwise into place: 0 is these many quarter turns before it, 1 is there. */
  turn(progress: number, quarters: number): void;
  /** Missing on a plain surface. Call its `follow` before drawing. */
  room: Room | undefined;
  /** Frames one tile in a color, or none. */
  frame(tile: number | null, color?: string): void;
  highlight(parts: readonly { tile: number; segment: string }[], color?: string): void;
  /** The tile and segment under a ray, or null. */
  pick(ray: THREE.Raycaster): { tile: number; segment: string } | null;
  triangles(): number;
}

/** Prepares a board on which all these tiles can appear, in this order. It lies on a table in the room, under this area if given, or on a plain surface of this color. */
export async function buildBoard(first: readonly PlacedTile[], seed: number, on: { table: TableKind; area?: Area } | { color: string }, colors: readonly string[] = PLAYERS.map((p) => p.color)): Promise<BoardScene> {
  const models = await loadModels(MODELS);
  let tiles: readonly PlacedTile[] = [], pieces: Piece[] = [], number = new Map<Piece, number>();
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(VIEW.sky.above, VIEW.sky.below, VIEW.sky.strength));
  const sun = new THREE.DirectionalLight(VIEW.sun.color, VIEW.sun.strength);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
  sun.shadow.autoUpdate = false; // The board only changes when a tile is placed.
  scene.add(sun, sun.target);
  let room: Room | undefined;
  if ("table" in on) room = furnish(scene, on.area ?? areaOf(first), on.table);
  else {
    scene.background = new THREE.Color(on.color);
    const table = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000).rotateX(-Math.PI / 2).translate(0, -0.76, 0), new THREE.MeshStandardNodeMaterial({ color: on.color, roughness: 1 }));
    table.receiveShadow = true; scene.add(table);
  }

  // One instanced mesh per model, with room for every piece of the board. They share one material: the paint is in the vertices.
  const paint = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.92 }), stretch = new THREE.Matrix4(), matrices = new WeakMap<Piece, THREE.Matrix4>();
  const placeOf = (p: Piece): THREE.Matrix4 => {
    if (!matrices.has(p)) matrices.set(p, new THREE.Matrix4().makeRotationY(p.turn).setPosition(p.x, 0, p.z).multiply(stretch.makeScale(p.stretch, 1, 1)));
    return matrices.get(p)!;
  };
  let kinds: { mesh: THREE.InstancedMesh; name: string; shown: Piece[]; space: number }[] = [];
  const large = first.length > 16 || "area" in on, paintTile = groundPainter(models, large ? 64 : 128), side = new THREE.MeshStandardNodeMaterial({ color: TERRAIN.soil, roughness: 1 });
  const grounds: { mesh: THREE.Mesh; top: THREE.MeshStandardNodeMaterial; painted: string }[] = [];

  function use(next: readonly PlacedTile[]): void {
    settle(); tiles = next; pieces = layout(tiles, seed); number = new Map(pieces.map((p, i) => [p, i]));
    const groups = Map.groupBy(pieces, (p) => p.model);
    for (const [name, list] of groups) {
      let kind = kinds.find((k) => k.name === name);
      if (!kind || kind.space < list.length) {
        if (kind) { scene.remove(kind.mesh); kind.mesh.dispose(); kinds = kinds.filter((k) => k !== kind); }
        const space = kinds.length && tiles !== first ? 2 * list.length : list.length, mesh = new THREE.InstancedMesh(models.get(name)!, paint, space);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.castShadow = name !== "tuft" && !name.startsWith("road"); mesh.receiveShadow = true; scene.add(mesh);
        kinds.push(kind = { mesh, name, shown: [], space });
      }
      list.forEach((p, i) => kind.mesh.setMatrixAt(i, placeOf(p)));
      kind.mesh.count = list.length; kind.mesh.computeBoundingSphere(); // Of all these tiles, so it stays right while fewer are shown.
    }
    tiles.forEach((t, i) => {
      if (!grounds[i]) {
        const top = new THREE.MeshStandardNodeMaterial({ roughness: 1 }), mesh = new THREE.Mesh(slab, [side, side, top, side, side, side]);
        mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh); grounds.push({ mesh, top, painted: "" });
      }
      grounds[i]!.mesh.position.set(t.x * TILE, 0, -t.y * TILE);
    });
    for (const g of grounds) g.mesh.visible = false;
  }

  const people = new THREE.Group(); scene.add(people);
  const cloth = colors.map((color) => new THREE.MeshStandardNodeMaterial({ vertexColors: true, color, roughness: 0.6 }));
  const toward = THREE.MathUtils.degToRad(VIEW.camera.azimuth + 90) * 0.7; // Standing meeples face the camera. Lying ones rest on their back with the head pointing away.
  let now: View = { count: 0, meeples: [], scenery: true, flat: false };

  // From above, a pale edge keeps green meeples apart from grass and black ones from shadows.
  const halo = models.get("meeple")!.clone(), haloPaint = new THREE.MeshBasicNodeMaterial({ color: THEMES.analysis.text, side: THREE.BackSide });
  halo.computeBoundingBox(); const heart = halo.boundingBox!.getCenter(new THREE.Vector3());
  halo.translate(-heart.x, -heart.y, -heart.z).scale(1.2, 1.2, 1).translate(heart.x, heart.y, heart.z);

  function figure(m: Meeple, material: THREE.Material, flat: boolean): THREE.Mesh {
    const mesh = new THREE.Mesh(models.get("meeple")!, material), lies = m.lying || flat, slide = lies ? HALF_MEEPLE : 0;
    mesh.position.set(m.x + slide * Math.sin(toward), m.lying ? 0.24 : flat ? 1.8 : 0.02, m.z + slide * Math.cos(toward));
    mesh.rotation.set(lies ? -Math.PI / 2 : 0, toward, 0, "YXZ");
    if (flat) mesh.add(new THREE.Mesh(halo, haloPaint));
    return mesh;
  }

  function show(view: View): void {
    settle(); now = view;
    const shown = standing(pieces, view.count, [...view.meeples, ...(view.spots ?? [])]).filter((p) => view.scenery || !p.scenery), groups = Map.groupBy(shown, (p) => p.model);
    for (const kind of kinds) {
      kind.shown = groups.get(kind.name) ?? [];
      kind.shown.forEach((p, i) => kind.mesh.setMatrixAt(i, placeOf(p)));
      kind.mesh.count = kind.shown.length; kind.mesh.visible = kind.shown.length > 0; kind.mesh.instanceMatrix.needsUpdate = true;
    }
    const shading = shown.filter((p) => !FLAT.has(p.model));
    grounds.forEach((g, i) => {
      g.mesh.visible = i < view.count && i < tiles.length; g.mesh.position.y = 0;
      if (!g.mesh.visible) return;
      const t = tiles[i]!, near = shading.filter((p) => Math.max(Math.abs(p.x - t.x * TILE), Math.abs(p.z + t.y * TILE)) < TILE / 2 + REACH);
      const wanted = [t.tile, t.x, t.y, t.rotation, ...near.map((p) => number.get(p))].join();
      if (g.top.map && g.painted === wanted) return; // Only tiles whose surroundings changed are painted again.
      const texture = paintTile(t, near, (g.top.map as THREE.CanvasTexture | null) ?? undefined);
      if (!g.top.map) { g.top.map = texture; g.top.needsUpdate = true; }
      g.painted = wanted;
    });
    people.clear();
    for (const m of view.meeples) { const mesh = figure(m, cloth[m.player]!, view.flat); mesh.castShadow = mesh.receiveShadow = true; mesh.userData = m; people.add(mesh); }
    drawShadows();
  }

  function drawShadows(): void {
    const area = areaOf(tiles.slice(0, now.count)), size = Math.hypot(area.width, area.depth), reach = size / 2 + 2;
    sun.target.position.set(area.x + area.width / 2, 0, area.z + area.depth / 2);
    sun.position.copy(direction(VIEW.sun.azimuth, VIEW.sun.elevation)).multiplyScalar(size + 20).add(sun.target.position);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 2 * size + 40 }); sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.needsUpdate = true;
  }

  // While a tile arrives, see-through copies stand in for its pieces, so the rest of the board can stay solid.
  const clear = <T extends THREE.Material>(m: T): T => { const copy = m.clone(); copy.transparent = true; return copy; };
  const thin = { paint: clear(paint), side: clear(side), top: new THREE.MeshStandardNodeMaterial({ roughness: 1, transparent: true }), cloth: cloth.map(clear) }, arriving = new THREE.Group(); scene.add(arriving);
  let solid: (() => void) | null = null;
  const settle = () => { solid?.(); solid = null; };

  /** Takes the newest tile off the shared meshes, so it can move by itself until settle(). */
  function loosen(): THREE.Mesh {
    const newest = now.count - 1, t = tiles[newest]!, { mesh: ground, top } = grounds[newest]!;
    if (!solid) {
      const folk = (people.children as THREE.Mesh[]).filter((m) => Math.round(m.userData.x / TILE) === t.x && Math.round(-m.userData.z / TILE) === t.y), height = folk.map((m) => m.position.y);
      const full = kinds.map((k) => k.mesh.count);
      for (const { mesh, shown } of kinds) for (let i = shown.length - 1; i >= 0 && shown[i]!.tile === newest; i--) { // The newest tile's pieces are the last ones of every kind.
        const copy = new THREE.Mesh(mesh.geometry, thin.paint); copy.matrixAutoUpdate = false; copy.matrix.copy(placeOf(shown[i]!)); copy.receiveShadow = true;
        arriving.add(copy); mesh.count = i; mesh.visible = i > 0;
      }
      thin.top.map = top.map; thin.top.needsUpdate = true; ground.material = [thin.side, thin.side, thin.top, thin.side, thin.side, thin.side];
      folk.forEach((m) => { for (const edge of m.children) edge.visible = false; m.material = thin.cloth[m.userData.player]!; m.userData = { ...m.userData, base: m.position.y }; });
      solid = () => {
        arriving.clear(); arriving.position.set(0, 0, 0); arriving.rotation.y = ground.rotation.y = 0; ground.material = [side, side, top, side, side, side]; ground.position.y = 0;
        for (const o of offers.children) o.visible = true;
        kinds.forEach((k, i) => { k.mesh.count = full[i]!; k.mesh.visible = full[i]! > 0; });
        folk.forEach((m, i) => { for (const edge of m.children) edge.visible = true; m.material = cloth[m.userData.player]!; m.position.y = height[i]!; });
      };
    }
    return ground;
  }

  function turn(progress: number, quarters: number): void {
    if (progress >= 1) { settle(); drawShadows(); return; }
    const ground = loosen(), { x, z } = ground.position, angle = (quarters * Math.PI / 2) * (1 - progress * progress * (3 - 2 * progress)), height = 1.5 * Math.sin(Math.PI * progress); // Lifted, so its corners clear the neighbors.
    ground.rotation.y = arriving.rotation.y = angle; ground.position.y = height;
    arriving.position.set(x - x * Math.cos(angle) - z * Math.sin(angle), height, z + x * Math.sin(angle) - z * Math.cos(angle)); // Around the middle of the tile.
    for (const m of [thin.paint, thin.side, thin.top, ...thin.cloth]) m.opacity = 1;
    for (const o of offers.children) if ("segment" in o.userData) o.visible = false; // Meeple spots come back when the tile lies still.
    sun.shadow.needsUpdate = false;
  }

  function arrive(progress: number): void {
    if (progress >= 1) { settle(); edgePaint.opacity = rimPaint.opacity = 1; edge.position.y = 0; drawShadows(); return; }
    const ground = loosen(), height = DROP * (1 - progress) ** 2;
    arriving.position.y = ground.position.y = edge.position.y = height;
    for (const m of people.children) if (m.userData.base !== undefined) m.position.y = m.userData.base + height;
    for (const m of [thin.paint, thin.side, thin.top, ...thin.cloth, edgePaint, rimPaint]) m.opacity = progress;
    sun.shadow.needsUpdate = false; // The shadow falls when the tile lands.
  }

  const edgePaint = new THREE.MeshBasicNodeMaterial({ transparent: true }), edge = new THREE.Group(); edge.visible = false; scene.add(edge);
  for (const [x, z, w, d] of [[0, -4.8, 10, 0.4], [0, 4.8, 10, 0.4], [-4.8, 0, 0.4, 9.2], [4.8, 0, 0.4, 9.2]] as const) edge.add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d).translate(x, 0.07, z), edgePaint));
  // A pale line inside the frame, because green vanishes on grass and black in shadow.
  const rimPaint = new THREE.MeshBasicNodeMaterial({ transparent: true, color: THEMES.analysis.text });
  for (const [x, z, w, d] of [[0, -4.52, 9.2, 0.16], [0, 4.52, 9.2, 0.16], [-4.52, 0, 0.16, 8.88], [4.52, 0, 0.16, 8.88]] as const) edge.add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d).translate(x, 0.07, z), rimPaint));
  const frame = (tile: number | null, color?: string) => {
    edge.visible = tile !== null;
    if (tile !== null) { edge.position.set(tiles[tile]!.x * TILE, 0, -tiles[tile]!.y * TILE); edgePaint.color.set(color!); }
  };

  const glow = new THREE.Group(), sheet = new THREE.PlaneGeometry(TILE, TILE).rotateX(-Math.PI / 2); scene.add(glow);
  const highlight = (parts: readonly { tile: number; segment: string }[], color?: string) => {
    for (const mesh of glow.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicNodeMaterial>[]) { mesh.material.map!.dispose(); mesh.material.dispose(); }
    glow.clear();
    for (const { tile, segment } of parts) {
      const t = tiles[tile]!, mesh = new THREE.Mesh(sheet, new THREE.MeshBasicNodeMaterial({ map: featureMask(t, segment, color!), transparent: true, opacity: 0.42, depthWrite: false }));
      mesh.position.set(t.x * TILE, 0.13, -t.y * TILE); glow.add(mesh);
    }
  };

  function pick(ray: THREE.Raycaster): { tile: number; segment: string } | null {
    const on = (x: number, z: number, city = false) => {
      const tile = tiles.findIndex((t, i) => i < now.count && Math.abs(x - t.x * TILE) <= TILE / 2 && Math.abs(z + t.y * TILE) <= TILE / 2);
      if (tile < 0) return null;
      const segment = segmentAt(tiles[tile]!, [x, z]);
      if (!city || segment[0] === "c") return { tile, segment };
      for (let r = 0.4; r < 2.5; r += 0.4) for (let a = 0; a < 6.28; a += 0.5) { // Walls stand on the border, and they belong to the city.
        const p = [x + r * Math.cos(a), z + r * Math.sin(a)] as const, t = tiles[tile]!;
        if (Math.max(Math.abs(p[0] - t.x * TILE), Math.abs(p[1] + t.y * TILE)) < TILE / 2 && segmentAt(t, p)[0] === "c") return { tile, segment: segmentAt(t, p) };
      }
      return { tile, segment };
    };
    const [hit] = ray.intersectObjects([...people.children, ...kinds.map((k) => k.mesh).filter((m) => m.visible), ...grounds.map((g) => g.mesh).filter((m) => m.visible)], false);
    if (!hit) return null;
    const kind = kinds.find((k) => k.mesh === hit.object);
    if (kind && !FLAT.has(kind.name)) { const p = kind.shown[hit.instanceId!]!; return on(p.x, p.z, /^(wall|tower|gate)/.test(p.model)); }
    if (hit.object.parent === people) {
      const m = hit.object.userData as Meeple;
      return m.segment === undefined ? on(m.x, m.z) : { tile: m.segment >> 3, segment: segments(tileType(tiles[m.segment >> 3]!.tile))[m.segment & 7]! };
    }
    return on(hit.point.x, hit.point.z);
  }

  // Free places are flat plates on the table. Meeple spots are figures, solid when chosen.
  const offers = new THREE.Group(), plate = new THREE.BoxGeometry(TILE - 0.6, 0.12, TILE - 0.6), plateEdge = new THREE.EdgesGeometry(plate); scene.add(offers);
  const platePaint = new THREE.MeshBasicNodeMaterial({ transparent: true, opacity: 0.24, depthWrite: false }), linePaint = new THREE.LineBasicNodeMaterial({ color: THEMES.analysis.text, transparent: true, opacity: 0.9 });
  const ghost = colors.map((color) => new THREE.MeshStandardNodeMaterial({ vertexColors: true, color, roughness: 0.6, transparent: true, opacity: 0.65 }));
  function offer(free: readonly { x: number; y: number }[], spots: readonly Meeple[], chosen: number | null, color: string): void {
    offers.clear(); platePaint.color.set(color);
    for (const { x, y } of free) {
      const mesh = new THREE.Mesh(plate, platePaint); mesh.position.set(x * TILE, -0.6, -y * TILE); mesh.userData = { x, y };
      mesh.add(new THREE.LineSegments(plateEdge, linePaint)); offers.add(mesh);
    }
    for (const m of spots) {
      const mesh = figure(m, m.segment === chosen ? cloth[m.player]! : ghost[m.player]!, now.flat); mesh.userData = { segment: m.segment }; offers.add(mesh);
    }
  }
  const pickOffer = (ray: THREE.Raycaster): Offer | null => {
    const hits = ray.intersectObjects(offers.children, false);
    return ((hits.find((h) => "segment" in h.object.userData) ?? hits[0])?.object.userData as Offer | undefined) ?? null;
  };

  const hint = new THREE.Group(), hintFrame = edge.clone(); hintFrame.visible = true; hint.visible = false; scene.add(hint);
  const hintPaint = new THREE.MeshBasicNodeMaterial({ transparent: true, opacity: 0.72, depthWrite: false });
  function suggest(move: { tile: PlacedTile; meeple: Meeple | null } | null, color?: string): void {
    hintPaint.map?.dispose(); hint.clear(); hint.visible = move !== null;
    if (!move) return;
    const map = new THREE.CanvasTexture(tilePicture(move.tile.tile, move.tile.rotation)), mesh = new THREE.Mesh(sheet, hintPaint);
    map.colorSpace = THREE.SRGBColorSpace; hintPaint.map = map; hintPaint.needsUpdate = true; edgePaint.color.set(color!);
    mesh.position.set(move.tile.x * TILE, 0.02, -move.tile.y * TILE); mesh.renderOrder = 1;
    hintFrame.position.set(mesh.position.x, 0, mesh.position.z);
    hint.add(mesh, hintFrame);
    if (move.meeple) hint.add(figure(move.meeple, cloth[move.meeple.player]!, now.flat));
  }

  const triangles = () => kinds.reduce((n, { mesh }) => n + (mesh.geometry.getIndex()!.count / 3) * mesh.count, 0);
  use(first);
  return { scene, use, offer, suggest, pickOffer, show, arrive, turn, room, frame, highlight, pick, triangles };
}
