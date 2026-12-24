// The playing table and the cozy room around it. Decoration only: nothing here depends on the game.
import * as THREE from "three/webgpu";
import { ROOM, TABLES, type TableKind } from "../design/tokens.ts";
import { seededRandom } from "../engine/random.ts";
import type { Area } from "./ground.ts";

/** The table top lies just under the tiles. */
const TOP = -0.76, FLOOR = -165;
/** The wall is one painted strip, repeated three times around. It covers these degrees above and below eye level. */
const WALL = { width: 4096, height: 1024, above: 18, below: 12, distance: 1000 };

function painted(width: number, height: number, paint: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
  paint(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.anisotropy = 4;
  return texture;
}

/** A square of wood with its grain along x. It repeats without a seam. */
function wood({ base, dark, light, boards }: (typeof TABLES)[TableKind]): THREE.CanvasTexture {
  const size = 2048, rows = { one: 1, joined: 9, planks: 6 }[boards], tall = size / rows;
  return painted(size, size, (c) => {
    const random = seededRandom(3, "wood"), turn = (2 * Math.PI) / size;
    c.fillStyle = base; c.fillRect(0, 0, size, size);
    for (let row = 0; row < rows; row++) {
      const top = row * tall;
      c.save(); c.beginPath(); c.rect(0, top, size, tall); c.clip();
      if (rows > 1) { // Every board has its own tone. Joined ones alternate, so that neighbors always differ a little.
        const lighter = boards === "joined" ? row % 2 === 0 : random() >= 0.5;
        c.globalAlpha = boards === "joined" ? (lighter ? 0.15 : 0.06) + random() * 0.22 : random() * 0.35; c.fillStyle = lighter ? light : dark; c.fillRect(0, top, size, tall);
      }
      for (let i = 0; i < 900 / rows; i++) {
        const y = top + random() * tall, sway = (4 + random() * 14) / Math.sqrt(rows), phase = random() * 6.28, waves = 1 + Math.floor(random() * 2);
        c.strokeStyle = random() < 0.6 ? dark : light; c.globalAlpha = 0.05 + random() * 0.16; c.lineWidth = 0.8 + random() ** 3 * 9;
        for (const shift of [-tall, 0, tall]) {
          c.beginPath();
          for (let x = 0; x <= size; x += 16) c.lineTo(x, y + shift + sway * Math.sin(x * turn * waves + phase) + 3 * Math.sin(x * turn * 5 + phase * 2));
          c.stroke();
        }
      }
      if (boards === "planks") { // A gap along each plank and one where two boards meet.
        const joint = random() * (size - 8);
        c.fillStyle = dark; c.globalAlpha = 0.9; c.fillRect(0, top, size, 5); c.fillRect(joint, top, 5, tall);
        c.fillStyle = light; c.globalAlpha = 0.35; c.fillRect(0, top + 5, size, 3);
        c.fillStyle = dark; c.globalAlpha = 0.9; for (const dx of [-26, 31]) for (const dy of [60, tall - 60]) { c.beginPath(); c.arc((joint + dx + size) % size, top + dy, 6, 0, 7); c.fill(); }
      }
      c.restore();
    }
  });
}

/** Short fibers in every direction. */
function cloth(color: string): THREE.CanvasTexture {
  return painted(512, 512, (c) => {
    const random = seededRandom(5, "felt");
    c.fillStyle = color; c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) { const x = random() * 512, y = random() * 512, a = random() * 6.28; c.strokeStyle = random() < 0.5 ? ROOM.dark : ROOM.wax; c.globalAlpha = 0.05; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 7 * Math.cos(a), y + 7 * Math.sin(a)); c.stroke(); }
  });
}

function wall(c: CanvasRenderingContext2D): void {
  const { width: W, height: H } = WALL, random = seededRandom(11, "room"), floor = 930, rail = 800;
  const box = (color: string, x: number, y: number, w: number, h: number, alpha = 1) => { c.globalAlpha = alpha; c.fillStyle = color; c.fillRect(x, y, w, h); c.globalAlpha = 1; };
  const glow = (x: number, y: number, r: number, alpha: number) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, ROOM.glow); g.addColorStop(1, "transparent");
    c.globalCompositeOperation = "lighter"; c.globalAlpha = alpha; c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
  };
  const oval = (color: string, x: number, y: number, rx: number, ry: number, turn = 0) => { c.fillStyle = color; c.beginPath(); c.ellipse(x, y, rx, ry, turn, 0, 7); c.fill(); };
  /** A raised wooden panel: light on its upper edges, dark on its lower ones. */
  const panel = (x: number, y: number, w: number, h: number) => { box(ROOM.woodLight, x, y, w, h); box(ROOM.woodDark, x + 3, y + 3, w - 3, h - 3); box(ROOM.wood, x + 6, y + 6, w - 12, h - 12); };
  const candle = (x: number, y: number) => { box(ROOM.brass, x - 7, y - 5, 14, 5); box(ROOM.wax, x - 3, y - 30, 6, 26); oval(ROOM.flame, x, y - 37, 3.5, 8); glow(x, y - 36, 130, 0.5); };

  // Damask wallpaper, a paneled base and moldings.
  box(ROOM.wallpaper, 0, 0, W, H);
  c.globalAlpha = 0.5;
  for (let row = 0; row < 14; row++) for (let x = 0; x < W; x += 64) {
    const cx = x + (row % 2) * 32, cy = row * 62;
    for (const [dx, dy, rx, ry, turn] of [[0, 0, 5, 18, 0], [-10, 2, 4, 13, 0.6], [10, 2, 4, 13, -0.6], [-12, -12, 3, 8, -0.7], [12, -12, 3, 8, 0.7], [0, 24, 9, 4, 0]] as const) oval(ROOM.damask, cx + dx, cy + dy, rx, ry, turn);
  }
  c.globalAlpha = 1;
  box(ROOM.wood, 0, rail, W, floor - rail); box(ROOM.woodLight, 0, rail, W, 7); box(ROOM.woodDark, 0, rail + 14, W, 4);
  for (let x = 12; x < W; x += 128) panel(x, rail + 28, 104, 78);
  box(ROOM.wood, 0, 150, W, 34); box(ROOM.brass, 0, 178, W, 5); box(ROOM.woodDark, 0, 0, W, 150);

  const bookcase = (x: number, w: number) => {
    box(ROOM.woodDark, x, 250, w, floor - 250); box(ROOM.wood, x - 12, 236, w + 24, 24); box(ROOM.woodLight, x - 12, 236, w + 24, 5);
    for (let y = 340; y < floor; y += 84) {
      for (let at = x + 16; at < x + w - 26;) {
        const thick = 7 + random() * 11, tall = 48 + random() * 20;
        if (random() < 0.07) { at += 22; continue; } // A gap now and then.
        box(ROOM.books[Math.floor(random() * ROOM.books.length)]!, at, y - tall, thick, tall); box(ROOM.brass, at, y - tall + 9, thick, 2, 0.7); box(ROOM.brass, at, y - 13, thick, 2, 0.7);
        box(ROOM.woodDark, at + thick - 2, y - tall, 2, tall, 0.5); at += thick + 0.5;
      }
      box(ROOM.wood, x, y, w, 10); box(ROOM.woodLight, x, y, w, 2);
    }
    for (const side of [x - 4, x + w / 2 - 8, x + w - 12]) { box(ROOM.wood, side, 250, 16, floor - 250); box(ROOM.woodLight, side, 250, 3, floor - 250); }
  };
  const painting = (x: number, y: number, w: number, h: number) => {
    box(ROOM.woodDark, x + 5, y + 8, w, h, 0.6); box(ROOM.brass, x, y, w, h); box(ROOM.woodDark, x + 7, y + 7, w - 14, h - 14); box(ROOM.brass, x + 10, y + 10, w - 20, h - 20);
    c.save(); c.beginPath(); c.rect(x + 14, y + 14, w - 28, h - 28); c.clip();
    box(ROOM.dusk, x, y, w, h); oval(ROOM.hills[0]!, x + w * 0.25, y + h, w * 0.6, h * 0.45); oval(ROOM.hills[1]!, x + w * 0.85, y + h * 1.05, w * 0.6, h * 0.4); oval(ROOM.wax, x + w * 0.68, y + h * 0.3, 8, 8);
    c.restore();
  };
  const windowAt = (x: number) => {
    box(ROOM.woodLight, x - 12, 290, 264, 480); box(ROOM.night, x, 302, 240, 456);
    for (let i = 0; i < 40; i++) box(ROOM.wax, x + random() * 240, 302 + random() * 300, 2, 2, 0.7);
    oval(ROOM.wax, x + 170, 390, 17, 17); oval(ROOM.hills[0]!, x + 120, 768, 118, 60);
    for (const dx of [76, 156]) box(ROOM.wood, x + dx, 302, 8, 456);
    for (const y of [410, 520, 630]) box(ROOM.wood, x, y, 240, 8);
    box(ROOM.wood, x - 24, 758, 288, 18);
    for (const [from, side] of [[x - 66, 1], [x + 196, -1]] as const) for (let i = 0; i < 11; i++) { // Drapes in folds.
      box(i % 2 ? ROOM.velvet : ROOM.velvetDark, from + i * 10, 268, 10, floor - 268); box(ROOM.brass, from + (side > 0 ? 0 : 6), 640, 104, 8, 0.12);
    }
    box(ROOM.velvetDark, x - 80, 250, 400, 44); for (let i = 0; i < 10; i++) oval(ROOM.velvet, x - 60 + i * 40, 290, 22, 20);
    box(ROOM.brass, x - 92, 244, 424, 8);
  };
  const fireplace = (x: number) => {
    box(ROOM.stone, x, 600, 420, floor - 600); box(ROOM.woodLight, x - 24, 584, 468, 8); box(ROOM.wood, x - 24, 592, 468, 22);
    for (let row = 0; row < 8; row++) for (let k = 0; k < 8; k++) box(ROOM.stoneDark, x + k * 60 + (row % 2) * 30 - 30, 614 + row * 40, 2, 40), box(ROOM.stoneDark, x, 614 + row * 40, 420, 2);
    c.fillStyle = ROOM.soot; c.beginPath(); c.moveTo(x + 80, floor); c.lineTo(x + 80, 740); c.arcTo(x + 210, 650, x + 340, 740, 170); c.lineTo(x + 340, 740); c.lineTo(x + 340, floor); c.fill();
    for (let i = 0; i < 26; i++) { const tall = 25 + random() * 75; c.globalAlpha = 0.75; oval(i % 3 ? ROOM.ember : ROOM.flame, x + 140 + random() * 140, floor - 24 - tall / 2, 8 + random() * 8, tall / 2, (random() - 0.5) * 0.4); }
    c.globalAlpha = 1; box(ROOM.woodDark, x + 125, floor - 26, 170, 14);
    glow(x + 210, floor - 70, 430, 0.75);
    painting(x + 90, 340, 240, 190); for (const dx of [20, 56, 364, 400]) candle(x + dx, 584);
  };
  const clock = (x: number) => { box(ROOM.wood, x, 330, 90, floor - 330); box(ROOM.woodLight, x - 8, 322, 106, 12); box(ROOM.woodDark, x + 14, 460, 62, 350); oval(ROOM.brass, x + 45, 400, 34, 34); oval(ROOM.wax, x + 45, 400, 28, 28); box(ROOM.soot, x + 44, 380, 3, 21); box(ROOM.soot, x + 45, 399, 15, 3); box(ROOM.brass, x + 43, 470, 4, 220); oval(ROOM.brass, x + 45, 700, 17, 17); };
  const sconce = (x: number) => { box(ROOM.brass, x - 3, 600, 6, 50); candle(x - 20, 610); candle(x + 20, 610); };

  bookcase(60, 620); sconce(760); fireplace(860); sconce(1380); bookcase(1460, 460);
  windowAt(2080); clock(2470); painting(2640, 420, 190, 250); sconce(2900); bookcase(2980, 620); painting(3680, 440, 280, 200); sconce(4020);

  // The room fades into the dark above and into the floor below.
  const fade = (from: number, to: number, color: string) => { const g = c.createLinearGradient(0, from, 0, to); g.addColorStop(0, "transparent"); g.addColorStop(1, color); c.fillStyle = g; c.fillRect(0, Math.min(from, to), W, Math.abs(to - from)); };
  fade(330, 0, ROOM.dark); fade(floor, floor + 50, ROOM.dark); box(ROOM.dark, 0, floor + 50, W, H);
}

/** Softens the wall as if it were out of focus. Wraps around, so the strip has no seam. */
function soft(source: HTMLCanvasElement): THREE.CanvasTexture {
  return painted(source.width, source.height, (c) => { c.filter = "blur(2.5px) saturate(0.55) brightness(1.1)"; for (const shift of [-1, 0, 1]) c.drawImage(source, shift * source.width, 0); });
}

const rug = () => painted(1024, 1024, (c) => {
  c.translate(512, 512);
  const ring = (color: string, r: number) => { c.fillStyle = color; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); };
  c.fillStyle = ROOM.dark; c.fillRect(-512, -512, 1024, 1024);
  ring(ROOM.brass, 400); ring(ROOM.velvetDark, 394); ring(ROOM.brass, 340); ring(ROOM.wallpaper, 336); ring(ROOM.brass, 270); ring(ROOM.velvet, 266);
  for (const [count, r, size, color] of [[36, 367, 13, ROOM.brass], [28, 303, 17, ROOM.damask], [16, 215, 24, ROOM.brass], [8, 120, 34, ROOM.velvetDark]] as const)
    for (let i = 0; i < count; i++) { c.save(); c.rotate((i * 2 * Math.PI) / count); c.fillStyle = color; c.beginPath(); c.ellipse(0, -r, size / 2, size, 0, 0, 7); c.fill(); c.restore(); }
  c.globalAlpha = 0.45; ring(ROOM.dark, 512); // The lamp light falls on the table, not under it.
});

export interface Room {
  /** Keeps the walls equally far from the camera, so nobody can walk through them. */
  follow(camera: THREE.Camera): void;
  setTable(kind: TableKind): void;
}

/** Adds the room, and a table under this area. */
export function furnish(scene: THREE.Scene, board: Area, table: TableKind): Room {
  scene.background = new THREE.Color(ROOM.dark);
  const x = board.x + board.width / 2, z = board.z + board.depth / 2, width = Math.max(300, board.width + 80), depth = Math.max(210, board.depth + 80);
  const outline = (inset: number, path: THREE.Path = new THREE.Shape()) => { const w = width / 2 - inset, d = depth / 2 - inset; path.moveTo(-w, -d); path.lineTo(w, -d); path.lineTo(w, d); path.lineTo(-w, d); path.closePath(); return path as THREE.Shape; };
  const lay = (mesh: THREE.Mesh, y: number) => { mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, y, z); mesh.receiveShadow = true; scene.add(mesh); };
  const timber = new THREE.MeshLambertNodeMaterial(), felt = new THREE.MeshLambertNodeMaterial();
  const inlay = new THREE.Mesh(new THREE.ShapeGeometry(outline(11.35)), felt); lay(inlay, TOP + 0.02);
  const setTable = (kind: TableKind) => {
    const change = (material: THREE.MeshLambertNodeMaterial, map: THREE.CanvasTexture, size: number) => { map.repeat.set(1 / size, 1 / size); material.map?.dispose(); material.map = map; material.needsUpdate = true; };
    change(timber, wood(TABLES[kind]), 110);
    inlay.visible = TABLES[kind].felt !== null;
    if (TABLES[kind].felt) change(felt, cloth(TABLES[kind].felt), 30);
  };
  setTable(table);
  lay(new THREE.Mesh(new THREE.ExtrudeGeometry(outline(3), { depth: 5, bevelSize: 3, bevelThickness: 2, bevelSegments: 5 }), timber), TOP - 7);
  for (const [from, to] of [[9, 9.7], [11, 11.35]] as const) { // Thin brass lines along the edge.
    const band = outline(from); band.holes.push(outline(to, new THREE.Path()));
    lay(new THREE.Mesh(new THREE.ShapeGeometry(band), new THREE.MeshLambertNodeMaterial({ color: ROOM.brass })), TOP + 0.03);
  }
  const floor = new THREE.Mesh(new THREE.CircleGeometry(700, 64), new THREE.MeshBasicNodeMaterial({ map: rug() }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(x, FLOOR, z); scene.add(floor);

  const { distance, above, below } = WALL, up = distance * Math.tan(THREE.MathUtils.degToRad(above)), down = distance * Math.tan(THREE.MathUtils.degToRad(below));
  const strip = soft(painted(WALL.width, WALL.height, wall).image as HTMLCanvasElement); strip.repeat.x = 3;
  const walls = new THREE.Mesh(new THREE.CylinderGeometry(distance, distance, up + down, 96, 1, true).translate(0, (up - down) / 2, 0), new THREE.MeshBasicNodeMaterial({ map: strip, side: THREE.BackSide }));
  walls.renderOrder = floor.renderOrder = 1; // Drawn last, so the hidden parts cost nothing.
  walls.frustumCulled = false; scene.add(walls);
  return { setTable, follow: (camera) => { walls.visible = camera instanceof THREE.PerspectiveCamera; walls.position.copy(camera.position); } };
}
