// Keeps modules separate: who may import whom, no graphics outside the viewer and site, no raw colors outside the design module.
import { globSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { pathToFileURL } from "node:url";

const ALLOWED: Record<string, string[]> = {
  engine: [],
  formats: ["engine"],
  agents: ["engine"],
  evaluation: ["engine", "agents"],
  vision: ["engine"],
  experiments: ["engine", "formats", "agents", "evaluation"],
  design: [],
  viewer: ["engine", "formats", "agents", "evaluation", "vision", "design"],
  site: ["engine", "formats", "agents", "evaluation", "design", "viewer"],
};

export function boundaryProblems(path: string, text: string): string[] {
  const module = path.split("/")[1]!;
  const allowed = ALLOWED[module];
  if (!allowed) return [`${path}: unknown module "${module}"`];
  const problems: string[] = [];
  for (const [, target] of text.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
    if (target!.startsWith(".")) {
      const [root, other] = posix.normalize(posix.join(posix.dirname(path), target!)).split("/");
      if (root === "src" ? other !== module && !allowed.includes(other!) : root !== "data") problems.push(`${path}: may not import ${target}`);
    } else if (module === "engine" || (/^three(\/|$)/.test(target!) && !["viewer", "site"].includes(module))) {
      problems.push(`${path}: may not import ${target}`);
    }
  }
  if (module !== "design" && /["'`:\s]#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/i.test(text)) problems.push(`${path}: raw color, use src/design`);
  return problems;
}

if (import.meta.url === pathToFileURL(process.argv[1]!).href) {
  const files = globSync("src/**/*.{ts,css,html}").map((f) => f.replaceAll("\\", "/"));
  const problems = files.flatMap((f) => boundaryProblems(f, readFileSync(f, "utf8")));
  problems.forEach((p) => console.error(p));
  console.log(`${files.length} files checked, ${problems.length} problems`);
  process.exitCode = problems.length ? 1 : 0;
}
