import assert from "node:assert/strict";
import { test } from "node:test";
import { boundaryProblems } from "../scripts/check-boundaries.ts";

test("allowed imports pass", () => {
  assert.deepEqual(boundaryProblems("src/engine/a.ts", 'import x from "./b.ts"; import d from "../../data/t.json"'), []);
  assert.deepEqual(boundaryProblems("src/agents/a.ts", 'import { x } from "../engine/tiles.ts"'), []);
  assert.deepEqual(boundaryProblems("src/viewer/a.ts", 'import * as THREE from "three"'), []);
});

test("forbidden imports and raw colors are caught", () => {
  for (const [path, text] of [
    ["src/engine/a.ts", 'import { x } from "../agents/greedy.ts"'],
    ["src/engine/a.ts", 'import fs from "node:fs"'],
    ["src/agents/a.ts", 'const v = await import("../viewer/scene.ts")'],
    ["src/agents/a.ts", 'import * as THREE from "three/webgpu"'],
    ["src/site/a.css", "a { color: #405B40; }"],
    ["src/mystery/a.ts", ""],
  ] as const)
    assert.equal(boundaryProblems(path, text).length, 1, `${path}: ${text}`);
});
