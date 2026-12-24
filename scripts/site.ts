// Builds the public site into _site/.   npm run site, then npm run view and open http://localhost:5173/_site/
import { cpSync, globSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { overview, resultsPage } from "../src/site/pages.ts";
import { REPLAYS } from "../src/viewer/games.ts";

/** The replay page for the site: the bundled script and styles instead of the development ones. */
function replayPage(): string {
  const source = readFileSync("src/viewer/index.html", "utf8");
  const swap = (text: string, from: RegExp, to: string) => { if (!from.test(text)) throw new Error(`src/viewer/index.html no longer has ${from}`); return text.replace(from, to); };
  let html = swap(source, /<script type="importmap">.*<\/script>\n/, "");
  html = swap(html, /(<link rel="stylesheet" href="[^"]*node_modules[^"]*">\n)+/, "");
  html = swap(html, /href="replay\.css"/, 'href="../app/viewer/replay.css"');
  return swap(html, /src="main\.ts"/, 'src="../app/viewer/main.js"');
}

export async function buildSite(out: string): Promise<void> {
  rmSync(out, { recursive: true, force: true });
  for (const folder of ["results", "replay"]) mkdirSync(`${out}/${folder}`, { recursive: true });
  writeFileSync(`${out}/index.html`, overview());
  writeFileSync(`${out}/results/index.html`, resultsPage());
  writeFileSync(`${out}/replay/index.html`, replayPage());
  const shared = { bundle: true, minify: true, loader: { ".woff2": "file", ".woff": "file" }, logLevel: "warning" } as const;
  await Promise.all([
    build({ ...shared, entryPoints: ["src/site/site.css"], outdir: out, assetNames: "fonts/[name]" }),
    build({ ...shared, stdin: { contents: ["alegreya/latin-500", "alegreya-sans/latin-400", "alegreya-sans/latin-700"].map((f) => `@import "@fontsource/${f}.css";`).join("") + '@import "./replay.css";', loader: "css", resolveDir: "src/viewer" }, outfile: `${out}/app/viewer/replay.css`, assetNames: "../../fonts/[name]" }),
    // Two folders deep, like the source, because the viewer finds models and games relative to its own file.
    build({ ...shared, entryPoints: ["src/viewer/main.ts", "src/viewer/thinker.ts"], outdir: `${out}/app/viewer`, format: "esm", target: "es2022" }),
  ]);
  // esbuild leaves the address of the background script as it is, so it still names the source file.
  const main = `${out}/app/viewer/main.js`, script = readFileSync(main, "utf8");
  if (script.split("./thinker.ts").length !== 2) throw new Error("main.js should name ./thinker.ts once");
  writeFileSync(main, script.replace("./thinker.ts", "./thinker.js"));
  cpSync("assets/models", `${out}/assets/models`, { recursive: true });
  for (const { name } of REPLAYS) cpSync(`data/replays/${name}.json`, `${out}/data/replays/${name}.json`);
  cpSync("docs/images/board.jpg", `${out}/board.jpg`);
}

if (import.meta.url === pathToFileURL(process.argv[1]!).href) {
  await buildSite("_site");
  const files = globSync("_site/**/*").filter((f) => statSync(f).isFile());
  console.log(`${files.length} files, ${(files.reduce((n, f) => n + statSync(f).size, 0) / 1e6).toFixed(1)} MB in _site/`);
}
