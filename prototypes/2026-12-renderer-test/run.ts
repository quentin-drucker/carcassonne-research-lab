// Opens the test page in headless Edge, one case at a time, and collects times and pictures in artifacts/renderer-test/.
//   node prototypes/2026-12-renderer-test/run.ts pictures | times | repeat [low-power | high-performance]
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";

const [what = "pictures", gpu = "high-performance"] = process.argv.slice(2);
const OUT = "artifacts/renderer-test";
mkdirSync(OUT, { recursive: true });
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json" };
let finished: (value: any) => void = () => {};
const server = createServer((request, response) => {
  if (request.method === "POST") {
    let body = "";
    request.on("data", (d) => (body += d)).on("end", () => { response.end(); finished(JSON.parse(body)); });
    return;
  }
  try {
    const path = normalize(new URL(request.url!, "http://localhost").pathname);
    response.setHeader("content-type", TYPES[extname(path)] ?? "application/octet-stream");
    response.end(readFileSync(join(process.cwd(), path)));
  } catch { response.writeHead(404).end(); }
});
await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
const port = (server.address() as { port: number }).port;

const cases = what === "pictures"
  ? ["none", "baked", "ssao", "gtao"].flatMap((shading) => ["default", "close"].map((view) => ({ shading, view, tiles: "9", backend: "webgpu" })))
  : what === "repeat" // The largest board in reverse order, also at the sharpness of a 2560 by 1600 screen.
  ? ["1", "1.6"].flatMap((sharpness) => ["gtao", "ssao", "baked", "none"].map((shading) => ({ shading, view: "default", tiles: "72", backend: "webgpu", sharpness })))
  : ["webgpu", "webgl"].flatMap((backend) => ["none", "baked", "ssao", "gtao"].flatMap((shading) => ["9", "72"].map((tiles) => ({ shading, view: "default", tiles, backend }))));
const rows = [];
for (const c of cases) {
  const url = `http://127.0.0.1:${port}/prototypes/2026-12-renderer-test/index.html?${new URLSearchParams({ ...c, gpu, ...(what !== "pictures" ? { measure: "1" } : {}) })}`;
  const browser = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", [
    "--headless=new", "--no-first-run", `--user-data-dir=${join(tmpdir(), `renderer-test-${gpu}`)}`, "--window-size=1650,1100",
    "--enable-webgpu-developer-features", gpu === "low-power" ? "--force_low_power_gpu" : "--force_high_performance_gpu", url], { stdio: "ignore" });
  const { picture, ...row } = await Promise.race([new Promise<any>((r) => (finished = r)), new Promise<any>((r) => setTimeout(r, 40000, { ...c, error: "no answer in 40 s" }))]);
  browser.kill();
  if (picture) writeFileSync(`${OUT}/${c.shading}-${c.view}.png`, Buffer.from(picture.split(",")[1], "base64"));
  rows.push(row);
  console.log(row.error ? `${JSON.stringify(c)} ${row.error}` : `${row.usedBackend.padEnd(6)} ${c.shading.padEnd(5)} ${c.tiles.padStart(2)} tiles  gpu ${row.gpuMs} ms (max ${row.gpuSlowest})${"sharpness" in c ? ` x${c.sharpness}` : ""}${row.impossible ? ` [${row.impossible} impossible]` : ""}  cpu ${row.cpuMs} ms  frame ${row.frameMs} ms  load ${row.loadedMs} ms  ${row.card}`);
}
writeFileSync(`${OUT}/${what}-${gpu}.json`, JSON.stringify(rows, null, 1));
server.close();
process.exit();
