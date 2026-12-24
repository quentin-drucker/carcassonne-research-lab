type Tokens = typeof import("../../src/design/tokens.ts");
type Placed = [name: string, x: number, z: number, turn?: number, tint?: string];
/** What to photograph. Each model: name, x, z, turn in degrees, tint. */
export const SHOTS = (players: Tokens["PLAYERS"], terrain: Tokens["TERRAIN"]) => {
  const [blue, gold] = players.map((p) => p.color);
  const A = { wall: "wall", tower: "tower", house: "house", tree: "tree", meeple: "meeple" };
  const B = { wall: "wall-blocks", tower: "tower-blocks", house: "house-shingle", tree: "tree-smooth", meeple: "meeple-badge" };
  const shots: Record<string, { models: Placed[]; [setting: string]: unknown }> = {};
  for (const [set, k] of Object.entries({ a: A, b: B })) {
    const row: Placed[] = [[k.wall, -2.5, 0], [k.tower, -0.7, 0], [k.house, 1.0, 0.1], [k.tree, 2.45, 0.1], [k.meeple, 3.75, 0.2, 20, blue], [k.meeple, 5.4, 0.3, 20, gold]];
    const near = { ground: terrain.grass, size: [800, 600], azimuth: -58, elevation: 27 };
    shots[`all-${set}`] = { ...near, size: [1600, 700], models: row, distance: 17, azimuth: -78, elevation: 23, target: [1.15, 0.8, 0] };
    shots[`wall-${set}`] = { ...near, models: [[k.wall, -1.8, 0], [k.tower, 0, 0], [k.wall, 1.8, 0]], distance: 11.5, target: [0, 0.8, 0] };
    shots[`house-${set}`] = { ...near, models: [[k.house, 0, 0]], distance: 9, target: [0, 0.75, 0] };
    shots[`tree-${set}`] = { ...near, models: [[k.tree, 0, 0]], distance: 7.5, target: [0, 0.75, 0] };
    shots[`meeple-${set}`] = { ...near, models: [[k.meeple, -0.75, 0, 25, blue], [k.meeple, 0.95, 0, 25, gold]], distance: 12, target: [0, 0.75, 0] };
    shots[`board-${set}`] = { ...near, models: row, distance: 40, azimuth: -52, elevation: 37, target: [1.2, 0.5, 0] }; // Nearer than the board camera, so every pair fits a sheet. sheets.py shrinks it to board size.
  }
  return shots;
};
