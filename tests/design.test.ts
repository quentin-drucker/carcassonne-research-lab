import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { contrast, difference, simulate, worstDifference } from "../scripts/color-math.ts";
import { styleGuide } from "../scripts/style-guide.ts";
import { PLAYERS, TERRAIN, THEMES } from "../src/design/tokens.ts";

const pairs = <T>(items: readonly T[]) => items.flatMap((a, i) => items.slice(i + 1).map((b) => [a, b] as const));
const atLeast = (value: number, least: number, what: string) => assert.ok(value >= least, `${what}: ${value.toFixed(1)}, needs ${least}`);

test("color measurements match known values", () => {
  assert.equal(contrast("#000000", "#ffffff"), 21);
  assert.equal(contrast("#777777", "#ffffff").toFixed(2), "4.48");
  assert.equal(difference("#000000", "#ffffff").toFixed(0), "100");
  assert.equal(simulate("#808080", "deutan"), "#808080");
  // Red and olive are the classic confusion: far apart normally, close without green cones.
  assert.ok(difference("#b5532f", "#8a6d00", "deutan") < 5 && difference("#b5532f", "#8a6d00") > 9);
});

test("text, controls and chart marks pass contrast on every surface", () => {
  for (const [name, t] of Object.entries(THEMES))
    for (const surface of ["page", "panel"] as const) {
      for (const key of ["text", "mutedText", "accent", "warning"] as const) atLeast(contrast(t[key], t[surface]), 4.5, `${name} ${key} on ${surface}`);
      for (const mark of [t.control, t.context, ...t.series]) atLeast(contrast(mark, t[surface]), 3, `${name} ${mark} on ${surface}`);
    }
});

test("player colors stay distinct from each other, with and without color blindness", () => {
  for (const [a, b] of pairs(PLAYERS)) {
    atLeast(worstDifference(a.color, b.color), 8, `${a.name} and ${b.name}`);
    atLeast(difference(a.color, b.color), 15, `${a.name} and ${b.name}, normal vision`);
  }
  assert.equal(new Set(PLAYERS.map((p) => p.emblem)).size, PLAYERS.length);
});

test("player colors stand out from the terrain and the analysis surfaces", () => {
  for (const { name, color } of PLAYERS) {
    // Plaster is house walls, which a meeple never stands on.
    for (const [ground, value] of Object.entries(TERRAIN)) atLeast(worstDifference(color, value), ground === "plaster" ? 6 : 8, `${name} on ${ground}`);
    for (const surface of ["page", "panel"] as const) atLeast(contrast(color, THEMES.analysis[surface]), 3, `${name} on ${surface}`);
  }
});

test("chart series stay distinct, and ramps run steadily from low to high", () => {
  for (const [name, t] of Object.entries(THEMES)) {
    for (const [a, b] of pairs(t.series)) {
      atLeast(worstDifference(a, b), 8, `${name} ${a} and ${b}`);
      atLeast(difference(a, b), 15, `${name} ${a} and ${b}, normal vision`);
    }
    const steps = t.sequential.map((c) => contrast(c, t.panel));
    steps.slice(1).forEach((c, i) => atLeast(c / steps[i]!, 1.15, `${name} step ${i + 2}`));
    atLeast(worstDifference(t.diverging[0]!, t.diverging.at(-1)!), 8, `${name} diverging ends`);
  }
});

test("the style guide page shows the current values", () => {
  assert.equal(readFileSync("docs/style-guide.html", "utf8"), styleGuide(), "run: npm run style-guide");
});
