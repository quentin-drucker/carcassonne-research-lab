import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { contrast, difference, simulate, worstDifference } from "../scripts/color-math.ts";
import { styleGuide } from "../scripts/style-guide.ts";
import { PLAYERS, TERRAIN, THEMES, WOOD } from "../src/design/tokens.ts";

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
  // The colors are those of real meeples (D-016). Green looks like red or blue to some people, so it is the last seat and only its emblem is certain.
  assert.equal(PLAYERS.at(-1)!.name, "Green");
  for (const [a, b] of pairs(PLAYERS.slice(0, 4))) atLeast(worstDifference(a.color, b.color), 8, `${a.name} and ${b.name}`);
  for (const [a, b] of pairs(PLAYERS)) atLeast(difference(a.color, b.color), 13, `${a.name} and ${b.name}, normal vision`);
  assert.deepEqual(PLAYERS.map((p) => p.color).sort(), Object.values(WOOD).sort(), "the board and real games use the same five colors");
  assert.equal(new Set(PLAYERS.map((p) => p.emblem)).size, PLAYERS.length);
});

test("player colors stand out from the ground a meeple stands on, and their outlines from every surface", () => {
  for (const { name, color } of PLAYERS) {
    for (const ground of ["grass", "grassLight", "road", "cityFloor"] as const) atLeast(worstDifference(color, TERRAIN[ground]), 7, `${name} on ${ground}`);
    // Black on a dark panel and yellow on parchment are carried by the outline, which is the text color.
    for (const [theme, t] of Object.entries(THEMES)) for (const surface of ["page", "panel"] as const) atLeast(Math.max(contrast(color, t[surface]), contrast(t.text, t[surface])), 3, `${name} or its outline on the ${theme} ${surface}`);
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
