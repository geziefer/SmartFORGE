// Stop: the developer may only finish when `npm run verify` passes.
// After three failed attempts it lets go, and the workflow records the failure.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const maxAttempts = 3;
const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const { session_id: session } = JSON.parse(readFileSync(0, "utf8"));
const counter = join(root, ".factory", `verify-attempts-${session}`);
const attempt = (existsSync(counter) ? Number(readFileSync(counter, "utf8")) : 0) + 1;

const result = spawnSync("npm", ["run", "verify"], { cwd: root, encoding: "utf8" });
if (result.status !== 0 && attempt <= maxAttempts) {
  mkdirSync(join(root, ".factory"), { recursive: true });
  writeFileSync(counter, String(attempt));
  const output = `${result.stdout}\n${result.stderr}`.trim().split("\n").slice(-80).join("\n");
  console.error(
    `npm run verify failed (attempt ${attempt} of ${maxAttempts}). Fix the cause, then finish.\n\n${output}`,
  );
  process.exit(2);
}
