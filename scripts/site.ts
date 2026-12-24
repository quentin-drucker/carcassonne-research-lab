// Builds the public site into _site/.   npm run site, then npm run view and open http://localhost:5173/_site/
import { cpSync, globSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { overview, resultsPage } from "../src/site/pages.ts";
import { REPLAYS } from "../src/viewer/games.ts";

/** A page of the viewer for the site: the bundled script and styles instead of the development ones. */
function viewerPage(name: "index" | "follow", script: string): string {
  const source = readFileSync(`src/viewer/${name}.html`, "utf8");
  const swap = (text: string, from: RegExp, to: string) => { if (!from.test(text)) throw new Error(`src/viewer/${name}.html no longer has ${from}`); return text.replace(from, to); };
  let html = swap(source, /<script type="importmap">.*<\/script>\n/, "");
  html = swap(html, /(<link rel="stylesheet" href="[^"]*node_modules[^"]*">\n)+/, "");
  html = swap(html, /href="replay\.css"/, 'href="../app/viewer/replay.css"');
  return swap(html, new RegExp(`src="${script}\\.ts"`), `src="../app/viewer/${script}.js"`);
}

export async function buildSite(out: string): Promise<void> {
  rmSync(out, { recursive: true, force: true });
  for (const folder of ["results", "replay", "follow"]) mkdirSync(`${out}/${folder}`, { recursive: true });
  writeFileSync(`${out}/index.html`, overview());
  writeFileSync(`${out}/results/index.html`, resultsPage());
  writeFileSync(`${out}/replay/index.html`, viewerPage("index", "main"));
  writeFileSync(`${out}/follow/index.html`, viewerPage("follow", "follow"));
  const shared = { bundle: true, minify: true, loader: { ".woff2": "file", ".woff": "file" }, logLevel: "warning" } as const;
  await Promise.all([
    build({ ...shared, entryPoints: ["src/site/site.css"], outdir: out, assetNames: "fonts/[name]" }),
    build({ ...shared, stdin: { contents: ["alegreya/latin-500", "alegreya-sans/latin-400", "alegreya-sans/latin-700"].map((f) => `@import "@fontsource/${f}.css";`).join("") + '@import "./replay.css";', loader: "css", resolveDir: "src/viewer" }, outfile: `${out}/app/viewer/replay.css`, assetNames: "../../fonts/[name]" }),
    // Two folders deep, like the source, because the viewer finds models and games relative to its own file.
    build({ ...shared, entryPoints: ["main", "thinker", "follow", "reader", "forecaster", "adviser"].map((f) => `src/viewer/${f}.ts`), outdir: `${out}/app/viewer`, format: "esm", target: "es2022" }),
  ]);
  // esbuild leaves the address of a background script as it is, so it still names the source file.
  for (const [page, worker] of [["main", "thinker"], ["follow", "reader"], ["follow", "forecaster"], ["follow", "adviser"]]) {
    const file = `${out}/app/viewer/${page}.js`, script = readFileSync(file, "utf8");
    if (script.split(`./${worker}.ts`).length !== 2) throw new Error(`${page}.js should name ./${worker}.ts once`);
    writeFileSync(file, script.replace(`./${worker}.ts`, `./${worker}.js`));
  }
  cpSync("assets/models", `${out}/assets/models`, { recursive: true });
  for (const { name } of REPLAYS) cpSync(`data/replays/${name}.json`, `${out}/data/replays/${name}.json`);
  cpSync("docs/images/board.jpg", `${out}/board.jpg`);
  cpSync("docs/images/trailer-poster.jpg", `${out}/trailer-poster.jpg`);
  cpSync("docs/trailer.mp4", `${out}/trailer.mp4`); // The README links to it too.
}

if (import.meta.url === pathToFileURL(process.argv[1]!).href) {
  await buildSite("_site");
  const files = globSync("_site/**/*").filter((f) => statSync(f).isFile());
  console.log(`${files.length} files, ${(files.reduce((n, f) => n + statSync(f).size, 0) / 1e6).toFixed(1)} MB in _site/`);
}
