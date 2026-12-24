// Runs every check at once. All of them must pass before a merge.
import { spawn } from "node:child_process";

const CHECKS: Record<string, string[]> = {
  typecheck: ["node_modules/typescript/bin/tsc"],
  tests: ["--test"],
  boundaries: ["scripts/check-boundaries.ts"],
  locks: ["scripts/locks.ts", "check"],
};

const results = await Promise.all(
  Object.entries(CHECKS).map(
    ([name, args]) =>
      new Promise<boolean>((resolve) => {
        const child = spawn(process.execPath, args);
        let output = "";
        child.stdout.on("data", (d) => (output += d));
        child.stderr.on("data", (d) => (output += d));
        child.on("close", (code) => {
          console.log(`${code === 0 ? "pass" : "FAIL"}  ${name}`);
          if (code !== 0) console.log(output);
          resolve(code === 0);
        });
      }),
  ),
);
process.exitCode = results.every(Boolean) ? 0 : 1;
