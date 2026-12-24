// Runs every check. All of them must pass before a merge.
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

function check(name: string): Promise<boolean> {
  const [command, ...args] = CHECKS[name]!;
  return new Promise((resolve) => {
    const child = spawn(command!, args);
    let output = "";
    child.stdout.on("data", (d) => (output += d));
    child.stderr.on("data", (d) => (output += d));
    child.on("error", (error) => (output += error.message));
    child.on("close", (code) => {
      console.log(`${code === 0 ? "pass" : "FAIL"}  ${name}`);
      if (code !== 0 || name === "speed") console.log(output.trimEnd());
      resolve(code === 0);
    });
  });
}

// Speed first and alone: on a small machine the other checks would take its processor time.
const fast = await check("speed"), rest = await Promise.all(Object.keys(CHECKS).filter((name) => name !== "speed").map(check));
process.exitCode = fast && rest.every(Boolean) ? 0 : 1;
