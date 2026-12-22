// PostToolUse: formats the file Claude just wrote, so formatting never fails a run.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const prettier = join(root, "node_modules/prettier/bin/prettier.cjs");
const { tool_input: input } = JSON.parse(readFileSync(0, "utf8"));

if (relative(root, input.file_path).startsWith("src/") && existsSync(prettier)) {
  const result = spawnSync(
    process.execPath,
    [prettier, "--write", "--ignore-unknown", input.file_path],
    { cwd: root, encoding: "utf8" },
  );
  if (result.status !== 0) {
    console.error(`Prettier could not format the file:\n${result.stderr}`);
    process.exit(2);
  }
}
