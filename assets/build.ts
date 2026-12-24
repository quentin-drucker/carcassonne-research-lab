// Builds the models in Blender with the colors from the style guide.
//   node assets/build.ts [names separated by commas]
import { spawnSync } from "node:child_process";
import { TERRAIN } from "../src/design/tokens.ts";

const blender = process.env.BLENDER ?? "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe";
const { status, stdout, stderr } = spawnSync(blender, ["-b", "--python-exit-code", "1", "--python", "assets/kit.py", "--", JSON.stringify(TERRAIN), "assets/models", process.argv[2] ?? "all"], { encoding: "utf8" });
console.log(stdout.split("\n").filter((l) => l.startsWith("MODEL")).join("\n"));
if (status) console.error(stdout.slice(-2000), stderr);
process.exitCode = status ?? 1;
