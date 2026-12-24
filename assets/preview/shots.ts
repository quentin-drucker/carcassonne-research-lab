type Tokens = typeof import("../../src/design/tokens.ts");
type Placed = [name: string, x: number, z: number, turn?: number, tint?: string];
/** What to photograph. Each model: name, x, z, turn in degrees, tint. */
export const SHOTS = (players: Tokens["PLAYERS"], terrain: Tokens["TERRAIN"]) => {
  const near = { ground: terrain.grass, size: [800, 600], azimuth: -58, elevation: 27 };
  const one = (name: string, distance: number, height: number, more = {}) => ({ ...near, models: [[name, 0, 0]] as Placed[], distance, target: [0, height, 0], ...more });
  const crowd: [string, number][] = [["house", 160], ["cottage", 160], ["tree", 200], ["tree-tall", 100], ["tree-small", 180], ["bush", 200], ["tower", 128], ["wall-1", 260], ["wall-2", 260], ["gate", 24], ["monastery", 6], ["road", 60], ["road-bend", 40], ["fence", 100], ["hedge", 80]];
  const [blue, gold] = players.map((p) => p.color);
  const row: Placed[] = [["wall-1", -6.4, 0], ["wall-2", -5.48, 0], ["tower", -4.6, 0], ["gate", -2.4, 0], ["house", 0.2, 0], ["cottage", 2.3, 0], ["monastery", 5.3, 0],
    ["tree", -6.4, 3], ["tree-tall", -5.2, 3], ["tree-small", -4.2, 3], ["bush", -3.2, 3.1], ["hedge", -1.8, 3.1], ["fence", 0, 3.1], ["meeple", 2, 3.1, 15, blue], ["meeple", 4, 3.1, 15, gold], ["road", 5.4, 3.2]];
  return {
    kit: { ground: terrain.grass, size: [1600, 900], models: row, distance: 36, azimuth: -84, elevation: 32, target: [0.7, 0.3, 1.4], reach: 10 },
    "kit-far": { ground: terrain.grass, size: [1600, 1000], models: row, distance: 128, azimuth: -52, elevation: 37, target: [0, 0, 0], reach: 10 },
    gate: one("gate", 12.5, 0.95), "gate-back": one("gate", 12.5, 0.95, { azimuth: 128 }),
    cottage: one("cottage", 9, 0.6), "cottage-back": one("cottage", 9, 0.6, { azimuth: 128 }),
    house: one("house", 9, 0.75), "house-back": one("house", 9, 0.75, { azimuth: 128 }),
    monastery: one("monastery", 16, 1.1), "monastery-back": one("monastery", 16, 1.1, { azimuth: 128 }),
    plants: { ...near, models: [["tree", -1.4, -0.3], ["tree-tall", -0.3, -0.5], ["tree-small", 0.7, -0.4], ["bush", 1.5, 0], ["hedge", 0.1, 1.0], ["fence", -1.3, 1.1]], distance: 13, target: [0, 0.6, 0.2], azimuth: -75 },
    road: { ...near, models: [["road", -5, 0], ["road-bend", 0, -5, -90]], distance: 24, elevation: 40, target: [0, 0, -0.8] },
    crowd: { ground: terrain.grass, models: [], crowd, azimuth: -52, elevation: 37, distance: 330, reach: 65, target: [0, 0, 0], gpu: "low-power", size: [2560, 1600] },
  };
};
