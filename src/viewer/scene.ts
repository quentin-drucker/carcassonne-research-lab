// Builds the 3D board from placed tiles and meeples.
import * as THREE from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { PLAYERS, TERRAIN, THEMES, VIEW } from "../design/tokens.ts";
import { areaOf, paintGround } from "./ground.ts";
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
    mesh.position.set(m.x, m.lying ? 0.24 : 0.02, m.z);
    // Standing meeples face the camera. Lying ones rest on their back with the head pointing away.
    mesh.rotation.set(m.lying ? -Math.PI / 2 : 0, THREE.MathUtils.degToRad(VIEW.camera.azimuth + 90) * 0.7, 0, "YXZ");
    mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
    if (!m.lying) standing.push([mesh, m]);
  });
  // Seen from straight above, a standing meeple is only a thin bar.
  const layMeeples = (flat: boolean) => { for (const [mesh, m] of standing) {
    const slide = flat ? 0.85 : 0, turn = mesh.rotation.y; // Half its height, so its middle lies on its spot.
    mesh.rotation.x = flat ? -Math.PI / 2 : 0; mesh.position.set(m.x + slide * Math.sin(turn), flat ? 1.8 : 0.02, m.z + slide * Math.cos(turn));
  } sun.shadow.needsUpdate = true; };

  const texture = paintGround(tiles, pieces, models, area);
  const top = new THREE.MeshStandardNodeMaterial({ map: texture, roughness: 1 }), side = new THREE.MeshStandardNodeMaterial({ color: TERRAIN.soil, roughness: 1 });
  for (const t of tiles) {
    const width = TILE - 0.03, slab = new THREE.BoxGeometry(width, 0.75, width).translate(t.x * TILE, -0.375, -t.y * TILE);
    const [p, uv] = [slab.getAttribute("position"), slab.getAttribute("uv")];
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - area.x) / area.width, 1 - (p.getZ(i) - area.z) / area.depth);
    const mesh = new THREE.Mesh(slab, [side, side, top, side, side, side]);
    mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
  }
  let bare: THREE.Texture | undefined; // The same ground without the shade of the scenery, painted when first needed.
  const showScenery = (on: boolean) => {
    scenery.visible = on; sun.shadow.needsUpdate = true;
    top.map = on ? texture : (bare ??= paintGround(tiles, pieces.filter((p) => !p.scenery), models, area));
  };
  const table = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000).rotateX(-Math.PI / 2).translate(0, -0.76, 0), new THREE.MeshStandardNodeMaterial({ color: THEMES.reading.page, roughness: 1 }));
  table.receiveShadow = true; scene.add(table);
  return { scene, size, center, triangles, layMeeples, showScenery };
}
