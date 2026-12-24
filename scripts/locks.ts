// Finished files are locked by checksum, so an accidental edit fails the gate.
//   node scripts/locks.ts check            compare every locked file
//   node scripts/locks.ts write <file...>  lock files, or accept a deliberate change to them
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const LOCK_FILE = "locks.json";
const locks: Record<string, string> = existsSync(LOCK_FILE) ? JSON.parse(readFileSync(LOCK_FILE, "utf8")) : {};
const checksum = (path: string) => createHash("sha256").update(readFileSync(path, "utf8").replaceAll("\r\n", "\n")).digest("hex");

const [mode, ...files] = process.argv.slice(2);
if (mode === "write" && files.length) {
  for (const file of files) locks[file.replaceAll("\\", "/")] = checksum(file);
  writeFileSync(LOCK_FILE, JSON.stringify(Object.fromEntries(Object.entries(locks).sort()), null, 2) + "\n");
  console.log(`locked ${files.length} file(s)`);
} else if (mode === "check") {
  const changed = Object.entries(locks).filter(([path, sum]) => !existsSync(path) || checksum(path) !== sum);
  for (const [path] of changed) console.error(`${path} is locked but was changed or removed`);
  console.log(`${Object.keys(locks).length} locked files, ${changed.length} changed`);
  process.exitCode = changed.length ? 1 : 0;
} else {
  console.error("usage: locks.ts check | write <file...>");
  process.exitCode = 2;
}
