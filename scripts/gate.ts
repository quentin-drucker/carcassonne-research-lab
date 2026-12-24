// Runs every check at once. All of them must pass before a merge.
import { spawn } from "node:child_process";

const NODE = process.execPath;
const CHECKS: Record<string, string[]> = {
  typecheck: [NODE, "node_modules/typescript/bin/tsc"],
  tests: [NODE, "--test"],
  boundaries: [NODE, "scripts/check-boundaries.ts"],
  locks: [NODE, "scripts/locks.ts", "check"],
  speed: [NODE, "scripts/speed.ts", "1"],
  checker: ["python", "-m", "unittest", "discover", "-s", "oracle"],
  statistics: ["python", "-m", "unittest", "discover", "-s", "analysis"],
};

const results = await Promise.all(
  Object.entries(CHECKS).map(
    ([name, [command, ...args]]) =>
      new Promise<boolean>((resolve) => {
        const child = spawn(command!, args);
        let output = "";
        child.stdout.on("data", (d) => (output += d));
        child.stderr.on("data", (d) => (output += d));
        child.on("error", (error) => (output += error.message));
        child.on("close", (code) => {
          console.log(`${code === 0 ? "pass" : "FAIL"}  ${name}`);
          if (code !== 0) console.log(output);
          resolve(code === 0);
        });
      }),
  ),
);
process.exitCode = results.every(Boolean) ? 0 : 1;
