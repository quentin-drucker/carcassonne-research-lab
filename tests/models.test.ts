import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

const files = readdirSync("assets/models").filter((f) => f.endsWith(".glb"));
const read = (file: string) => {
  const bytes = readFileSync(`assets/models/${file}`);
  assert.equal(bytes.toString("latin1", 0, 4), "glTF", file);
  const json = JSON.parse(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)));
  const { attributes } = json.meshes[0].primitives[0];
  return { size: bytes.length, painted: "COLOR_0" in attributes, ...(json.accessors[attributes.POSITION] as { min: number[]; max: number[] }) };
};

test("the kit has every model from step 2.4", () => {
  for (const name of ["wall-1", "wall-2", "tower", "gate", "house", "cottage", "monastery", "road", "road-bend", "fence", "tree", "tree-tall", "tree-small", "bush", "hedge", "meeple"]) assert.ok(files.includes(`${name}.glb`), name);
});

test("models are painted, stand on the ground and fit on a tile", () => {
  for (const file of files) {
    const { painted, min, max } = read(file);
    assert.ok(painted, `${file} has no paint`);
    assert.ok(Math.abs(min[1]!) < 0.15, `${file} starts at height ${min[1]}`);
    for (const axis of [0, 2]) assert.ok(max[axis]! - min[axis]! < 5.6, `${file} is too wide for a tile`);
  }
});

test("the kit stays under 5 MB, half of the first-load budget", () => {
  assert.ok(files.reduce((sum, f) => sum + read(f).size, 0) < 5e6);
});
