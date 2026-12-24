// Shows the 3D board in a browser. Node strips the types while serving, so there is no build step.
//   node scripts/view.ts            serves http://localhost:5173/src/viewer/index.html
//   node scripts/view.ts pictures [names]   saves all or some views to artifacts/diorama/ with headless Edge
import { TABLES } from "../src/design/tokens.ts";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { stripTypeScriptTypes } from "node:module";
import { tmpdir } from "node:os";
import { extname, join, normalize, sep } from "node:path";

const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".ts": "text/javascript", ".json": "application/json", ".css": "text/css", ".woff2": "font/woff2", ".woff": "font/woff", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };
const PUBLIC = ["src", "assets", "data", "node_modules", "_site"];
type Result = { image?: string; error?: string; triangles?: number; gpuMs?: number; buildMs?: number };
let received: (r: Result) => void = () => {};
const pictures = process.argv[2] === "pictures";

const server = createServer((request, response) => {
  if (request.method === "POST" && pictures) {
    const parts: Buffer[] = [];
    request.on("data", (d) => parts.push(d)).on("end", () => { response.end(); received(JSON.parse(Buffer.concat(parts).toString())); });
    return;
  }
  if (request.url === "/") { response.writeHead(302, { location: "/src/viewer/index.html" }).end(); return; }
  try {
    const path = normalize(decodeURIComponent(new URL(request.url!, "http://localhost").pathname).replace(/\/$/, "/index.html")).slice(1);
    if (!PUBLIC.includes(path.split(sep)[0]!)) throw new Error("not public");
    const file = readFileSync(path);
    response.setHeader("content-type", TYPES[extname(path)] ?? "application/octet-stream");
    response.end(extname(path) === ".ts" ? stripTypeScriptTypes(file.toString()) : file);
  } catch { response.writeHead(404).end(); }
});
await new Promise<void>((done) => server.listen(pictures ? 0 : 5173, "127.0.0.1", done));
const page = `http://localhost:${(server.address() as { port: number }).port}/src/viewer/index.html`;

if (!pictures) console.log(page);
else {
  const OUT = "artifacts/diorama"; mkdirSync(OUT, { recursive: true });
  const FULL = "game=balanced-blocker&turn=71";
  const shots: Record<string, string> = {
    default: "board=diorama&picture=default", close: "board=diorama&picture=close", top: "board=diorama&picture=top", "top-plain": "board=diorama&picture=top&scenery=off",
    "all-tiles": "board=all&picture=default", "all-tiles-top": "board=all&picture=top",
    overview: "game=experts-4&turn=71&picture=default", // Cropped to 1600 x 940 for docs/images/board.jpg.
    game: `${FULL}&picture=default`, "game-close": `${FULL}&picture=close`, "game-top": `${FULL}&picture=top`, "game-weak": `${FULL}&picture=default&gpu=low-power`, "game-weak-most": `${FULL}&picture=default&gpu=low-power&sharp=1.323`, "game-weak-sharp": `${FULL}&picture=default&gpu=low-power&sharp=1.6`,
    "game-low-fire": `${FULL}&picture=low&from=5`, "game-low-window": `${FULL}&picture=low&from=35`, "game-low": `${FULL}&picture=low`, "game-low-east": `${FULL}&picture=low&from=60`, "game-low-west": `${FULL}&picture=low&from=170`,
    arriving: "game=balanced-blocker&turn=20&picture=default&arriving=0.4", "arriving-top": "game=balanced-blocker&turn=20&picture=top&arriving=0.4",
    ...Object.fromEntries(Object.keys(TABLES).flatMap((t) => [[`table-${t}`, `game=balanced-blocker&turn=30&picture=default&table=${t}`], [`table-${t}-low`, `game=balanced-blocker&turn=30&picture=low&from=5&table=${t}`]])),
    // The same turn reached directly, by steps from both sides, and from the end. The pictures must be identical.
    jump: "game=balanced-blocker&turn=40&picture=default", walk: "game=balanced-blocker&turn=40&picture=default&via=36,37,38,39,41,43,42,41", back: "game=balanced-blocker&turn=40&picture=default&via=72,10",
  };
  const wanted = process.argv.slice(3);
  for (const [name, query] of Object.entries(shots).filter(([n]) => !wanted.length || wanted.includes(n))) {
    const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--no-first-run", `--user-data-dir=${join(tmpdir(), `diorama-${name.includes("weak")}`)}`, "--window-size=1650,1100", "--enable-webgpu-developer-features",
      name.includes("weak") ? "--force_low_power_gpu" : "--force_high_performance_gpu", `${page}?${query}`], { stdio: "ignore" });
    const result = await Promise.race([new Promise<Result>((r) => (received = r)), new Promise<Result>((r) => setTimeout(r, 20000, { error: "no answer in 20 s" }))]);
    edge.kill();
    if (result.image) writeFileSync(`${OUT}/${name}.png`, Buffer.from(result.image.split(",")[1]!, "base64"));
    console.log(name, result.error ?? `${result.triangles} triangles, ${result.gpuMs?.toFixed(2)} ms per frame, built in ${result.buildMs?.toFixed(0)} ms`);
  }
  process.exit();
}
