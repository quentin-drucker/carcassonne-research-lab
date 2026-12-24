import assert from "node:assert/strict";
import { existsSync, globSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import { test } from "node:test";
import { Ajv } from "ajv";
import results from "../data/site/first-results.json" with { type: "json" };
import tables from "../data/site/table-results.json" with { type: "json" };
import { buildSite } from "../scripts/site.ts";
import { level, turnsOf, winShare } from "../src/site/pages.ts";


test("the result data has the documented shape", () => {
  const check = new Ajv({ strict: false }).compile(JSON.parse(readFileSync("schemas/first-results.schema.json", "utf8")));
  assert.ok(check(results), JSON.stringify(check.errors));
  for (const { share, low, high } of [...results.tournament.pairs, ...results.seats.flatMap((r) => r.seats)]) assert.ok(low <= share && share <= high);
  for (const r of results.seats) assert.ok(Math.abs(r.seats.reduce((n, s) => n + s.share, 0) - 1) < 1e-3, `${r.agent} ${r.players}: shares add up to 1`);
});

test("the results of bigger tables have the documented shape", () => {
  const check = new Ajv({ strict: false }).compile(JSON.parse(readFileSync("schemas/table-results.schema.json", "utf8")));
  assert.ok(check(tables), JSON.stringify(check.errors));
  for (const { players, shares } of [...tables.experts, ...tables.simple]) {
    const all = Object.values(shares); for (const { share, low, high } of all) assert.ok(low <= share && share <= high);
    assert.ok(Math.abs(all.reduce((n, s) => n + s.share, 0) - all.length / players) < 1e-3, `${players} players: everyone sits equally often, so the shares add up to ${all.length} / ${players}`);
  }
});

test("a pairing read from either side adds up to 1", () => {
  const a = winShare("balanced", "greedy"), b = winShare("greedy", "balanced");
  assert.equal(a.share + b.share, 1);
  assert.ok(a.share > 0.8 && a.low <= a.share && a.share <= a.high && b.low <= b.share && b.share <= b.high);
  assert.deepEqual([0.15, 0.36, 0.5, 0.66, 0.85].map(level), [1, 2, 3, 4, 5]);
});

test("turns per seat add up to the 71 tiles", () => {
  for (const k of [2, 3, 4, 5]) assert.equal(Array.from({ length: k }, (_, i) => turnsOf(i, k)).reduce((a, b) => a + b), 71);
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => turnsOf(i, 5)), [15, 14, 14, 14, 14]);
});

test("the built site is complete, small enough and has no broken links", async () => {
  const out = mkdtempSync(join(tmpdir(), "site-"));
  try {
    await buildSite(out);
    const files = globSync("**/*", { cwd: out }).map((f) => f.replaceAll("\\", "/")).filter((f) => statSync(join(out, f)).isFile());
    // Gate 4 limits the first load. The trailer is not part of it, because a page may only load it when someone presses play.
    assert.ok(files.filter((f) => f !== "trailer.mp4").reduce((n, f) => n + statSync(join(out, f)).size, 0) < 10e6, "over 10 MB");
    for (const f of files.filter((f) => /\.(html|js|css)$/.test(f))) {
      const rest = readFileSync(join(out, f), "utf8").replace(/<video [^>]*preload="none"[^>]*>/g, (tag) => (tag.includes("autoplay") ? tag : ""));
      assert.ok(!rest.includes("trailer.mp4"), `${f} loads the trailer by itself`);
    }
    const pages = files.filter((f) => f.endsWith(".html"));
    assert.deepEqual(pages.sort(), ["follow/index.html", "index.html", "replay/index.html", "results/index.html"]);
    for (const page of pages) {
      const html = readFileSync(join(out, page), "utf8");
      assert.doesNotMatch(html, /node_modules|undefined|NaN|\.ts"/, page);
      for (const [, link] of html.matchAll(/(?:href|src)="([^"]*)"/g)) {
        if (/^(https:|data:|#)/.test(link!)) continue;
        const game = /[?&]game=([^&]+)/.exec(link!)?.[1];
        if (game) assert.ok(existsSync(join(out, `data/replays/${game}.json`)), `${page} links to the game ${game}`);
        let target = posix.join(posix.dirname(page), link!.split("?")[0]!);
        if (target.endsWith("/") || target === ".") target = posix.join(target, "index.html");
        assert.ok(existsSync(join(out, target)), `${page} links to ${link}`);
      }
    }
  } finally { rmSync(out, { recursive: true, force: true }); }
});
