// Checks what a change touches before it runs or ships:
// node check-patch.mjs <change.patch>
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { findShortcuts } from "./shortcuts.mjs";

const patch = process.argv[2];
const isTest = (path) => /\.test\.tsx?$/.test(path);
const git = (...args) => execFileSync("git", ["apply", ...args, patch], { encoding: "utf8" });
const problems = [];

if (readFileSync(patch, "utf8").trim() === "") {
  console.log("- Nothing was changed.");
  process.exit(1);
}

const paths = git("--numstat", "-z")
  .split("\0")
  .filter(Boolean)
  .map((entry) => entry.split("\t")[2]);
for (const path of paths) {
  if (!path.startsWith("src/")) problems.push(`\`${path}\` is outside \`src/\`.`);
}
if (!paths.some(isTest)) problems.push("No test was added or changed.");

for (const line of git("--summary").split("\n")) {
  const [, action, mode, path] = line.match(/^ (create|delete) mode (\d+) (.+)$/) ?? [];
  if (action === "delete" && isTest(path)) problems.push(`The test file \`${path}\` was deleted.`);
  if (action === "create" && mode !== "100644") problems.push(`\`${path}\` is not a regular file.`);
}

const added = readFileSync(patch, "utf8")
  .split("\n")
  .filter((line) => line.startsWith("+") && !line.startsWith("+++ "))
  .join("\n");
for (const name of findShortcuts(added)) problems.push(`The change adds ${name}.`);

if (problems.length > 0) {
  console.log(problems.map((problem) => `- ${problem}`).join("\n"));
  process.exit(1);
}
console.log(`Change accepted: ${paths.join(", ")}`);
