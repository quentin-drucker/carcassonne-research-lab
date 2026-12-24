// Builds the 3D board from placed tiles and meeples.
import * as THREE from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { PLAYERS, TERRAIN, THEMES, VIEW } from "../design/tokens.ts";
import { areaOf, groundPainter } from "./ground.ts";
import { type Meeple, type Piece, type PlacedTile, TILE, layout } from "./layout.ts";

/** Direction toward something seen at this azimuth and elevation, in degrees. */
export function direction(azimuth: number, elevation: number): THREE.Vector3 {
  const [a, e] = [THREE.MathUtils.degToRad(azimuth), THREE.MathUtils.degToRad(elevation)];
  return new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), -Math.sin(a) * Math.cos(e));
}

export async function createRenderer(options: ConstructorParameters<typeof THREE.WebGPURenderer>[0]): Promise<THREE.WebGPURenderer> {
  const renderer = new THREE.WebGPURenderer({ antialias: true, ...options });
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = VIEW.exposure;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  await renderer.init();
  return renderer;
}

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

export interface BoardScene { scene: THREE.Scene; size: number; center: THREE.Vector3; triangles: number; layMeeples(flat: boolean): void; showScenery(on: boolean): void }

export async function buildBoard(tiles: readonly PlacedTile[], meeples: readonly Meeple[], seed: number): Promise<BoardScene> {
  const pieces = layout(tiles, meeples, seed);
  const models = await loadModels([...pieces.map((p) => p.model), "meeple"]);
  const area = areaOf(tiles);
  const center = new THREE.Vector3(area.x + area.width / 2, 0, area.z + area.depth / 2), size = Math.hypot(area.width, area.depth);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(THEMES.reading.page);

  scene.add(new THREE.HemisphereLight(VIEW.sky.above, VIEW.sky.below, VIEW.sky.strength));
  const sun = new THREE.DirectionalLight(VIEW.sun.color, VIEW.sun.strength), reach = size / 2 + 2;
  sun.position.copy(direction(VIEW.sun.azimuth, VIEW.sun.elevation)).multiplyScalar(size + 20).add(center);
  sun.target.position.copy(center); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 2 * size + 40 });
  sun.shadow.mapSize.set(4096, 4096); sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
  sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true; // The board only changes when a tile is placed.
  scene.add(sun, sun.target);

  // Every model shares one material. The paint is in the vertices.
  const paint = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.92 });
  let triangles = 0;
  const add = (parent: THREE.Object3D, name: string, list: readonly Piece[]) => {
    const geometry = models.get(name)!, mesh = new THREE.InstancedMesh(geometry, paint, list.length);
    const matrix = new THREE.Matrix4(), scale = new THREE.Matrix4();
    list.forEach((p, i) => mesh.setMatrixAt(i, matrix.makeRotationY(p.turn).setPosition(p.x, 0, p.z).multiply(scale.makeScale(p.stretch, 1, 1))));
    mesh.castShadow = name !== "tuft" && !name.startsWith("road"); mesh.receiveShadow = true;
    mesh.computeBoundingSphere(); parent.add(mesh);
    triangles += (geometry.getIndex()!.count / 3) * list.length;
  };
  const scenery = new THREE.Group(); scene.add(scenery);
  for (const [name, list] of Map.groupBy(pieces, (p) => p.model)) {
    const [loose, fixed] = [list.filter((p) => p.scenery), list.filter((p) => !p.scenery)];
    if (loose.length) add(scenery, name, loose);
    if (fixed.length) add(scene, name, fixed);
  }
  const standing: [THREE.Mesh, Meeple][] = [];
  meeples.forEach((m) => {
    const mesh = new THREE.Mesh(models.get("meeple")!, new THREE.MeshStandardNodeMaterial({ vertexColors: true, color: PLAYERS[m.player]!.color, roughness: 0.6 }));
    const turn = THREE.MathUtils.degToRad(VIEW.camera.azimuth + 90) * 0.7, slide = m.lying ? HALF_MEEPLE : 0;
    mesh.position.set(m.x + slide * Math.sin(turn), m.lying ? 0.24 : 0.02, m.z + slide * Math.cos(turn));
    // Standing meeples face the camera. Lying ones rest on their back with the head pointing away.
    mesh.rotation.set(m.lying ? -Math.PI / 2 : 0, turn, 0, "YXZ");
    mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
    if (!m.lying) standing.push([mesh, m]);
  });
  // Seen from straight above, a standing meeple is only a thin bar.
  const layMeeples = (flat: boolean) => { for (const [mesh, m] of standing) {
    const slide = flat ? HALF_MEEPLE : 0, turn = mesh.rotation.y;
    mesh.rotation.x = flat ? -Math.PI / 2 : 0; mesh.position.set(m.x + slide * Math.sin(turn), flat ? 1.8 : 0.02, m.z + slide * Math.cos(turn));
  } sun.shadow.needsUpdate = true; };

  // Pixels per unit of ground. A full board shares about the same memory as a small one.
  const paintTile = groundPainter(models, tiles.length > 16 ? 64 : 128), side = new THREE.MeshStandardNodeMaterial({ color: TERRAIN.soil, roughness: 1 });
  const tops = tiles.map((t) => {
    const top = new THREE.MeshStandardNodeMaterial({ map: paintTile(t, pieces), roughness: 1 });
    const mesh = new THREE.Mesh(slab, [side, side, top, side, side, side]);
    mesh.position.set(t.x * TILE, 0, -t.y * TILE); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
    return top;
  });
  const dressed = tops.map((top) => top.map);
  let bare: THREE.Texture[] | undefined; // The same ground without the shade of the scenery, painted when first needed.
  const showScenery = (on: boolean) => {
    scenery.visible = on; sun.shadow.needsUpdate = true;
    const maps = on ? dressed : (bare ??= tiles.map((t) => paintTile(t, pieces.filter((p) => !p.scenery))));
    tops.forEach((top, i) => (top.map = maps[i]!));
  };
  const table = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000).rotateX(-Math.PI / 2).translate(0, -0.76, 0), new THREE.MeshStandardNodeMaterial({ color: THEMES.reading.page, roughness: 1 }));
  table.receiveShadow = true; scene.add(table);
  return { scene, size, center, triangles, layMeeples, showScenery };
}
