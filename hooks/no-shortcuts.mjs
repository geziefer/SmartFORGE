// PreToolUse: refuses an edit under src/ that switches a check off.
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { findShortcuts } from "../pipeline/shortcuts.mjs";

const { tool_input: input } = JSON.parse(readFileSync(0, "utf8"));
const path = relative(process.env.CLAUDE_PROJECT_DIR ?? process.cwd(), input.file_path);

if (path.startsWith("src/")) {
  const before = findShortcuts(input.old_string ?? "");
  const added = findShortcuts(input.new_string ?? input.content ?? "").filter(
    (name) => !before.includes(name),
  );
  if (added.length > 0) {
    console.error(`Refused: this edit adds ${added.join(" and ")}. Fix the cause instead.`);
    process.exit(2);
  }
}
