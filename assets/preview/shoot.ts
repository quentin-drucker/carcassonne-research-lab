// Takes pictures of the models in headless Edge: node assets/preview/shoot.ts [names separated by commas]
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { PLAYERS, TERRAIN } from "../../src/design/tokens.ts";
import { SHOTS } from "./shots.ts";

const OUT = "artifacts/models"; mkdirSync(OUT, { recursive: true });
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript" };
let finished: (v: any) => void = () => {};
const server = createServer((q, r) => {
  if (q.method === "POST") { let b = ""; q.on("data", (d) => (b += d)).on("end", () => { r.end(); finished(JSON.parse(b)); }); return; }
  try { const p = normalize(new URL(q.url!, "http://localhost").pathname); r.setHeader("content-type", TYPES[extname(p)] ?? "application/octet-stream"); r.end(readFileSync(join(process.cwd(), p))); } catch { r.writeHead(404).end(); }
});
await new Promise<void>((d) => server.listen(0, "127.0.0.1", d));
const wanted = process.argv[2]?.split(",");
for (const [name, shot] of Object.entries(SHOTS(PLAYERS, TERRAIN))) {
  if (wanted && !wanted.includes(name)) continue;
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/assets/preview/index.html?${new URLSearchParams({ shot: JSON.stringify(shot) })}`;
  const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--no-first-run", `--user-data-dir=${join(tmpdir(), `models-${shot.gpu ?? "fast"}`)}`, "--window-size=1650,1100", shot.gpu === "low-power" ? "--force_low_power_gpu" : "--force_high_performance_gpu", "--enable-webgpu-developer-features", url], { stdio: "ignore" });
  const got = await Promise.race([new Promise<any>((r) => (finished = r)), new Promise<any>((r) => setTimeout(r, 25000, { error: "no answer in 25 s" }))]);
  edge.kill();
  if (got.picture) writeFileSync(`${OUT}/${name}.png`, Buffer.from(got.picture.split(",")[1], "base64"));
  console.log(name, got.error ?? `${got.triangles} triangles${got.gpuMs ? `, ${got.gpuMs.toFixed(1)} ms on ${got.card}` : ""}`);
}
process.exit();
