// Reads Claude's event stream, prints one readable line per action for the
// workflow log, and saves the final result to the given file.
import { writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const target = process.argv[2];
const short = (text) => {
  const line = String(text ?? "").replace(/\s+/g, " ").trim();
  return line.length > 160 ? `${line.slice(0, 157)}...` : line;
};

let result;
for await (const line of createInterface({ input: process.stdin })) {
  let event;
  try {
    event = JSON.parse(line);
  } catch {
    console.log(line);
    continue;
  }
  if (event.type === "result") result = event;
  if (event.type !== "assistant") continue;
  for (const block of event.message.content) {
    if (block.type === "text" && block.text.trim()) console.log(`  ${short(block.text)}`);
    if (block.type === "tool_use") {
      const { file_path, command, pattern } = block.input ?? {};
      console.log(`> ${block.name} ${short(file_path ?? command ?? pattern)}`);
    }
  }
}

if (!result) {
  console.error("Claude ended without a result.");
  process.exit(1);
}
writeFileSync(target, JSON.stringify(result, null, 2));

for (const denied of result.permission_denials ?? []) {
  const { file_path, command } = denied.tool_input ?? {};
  console.log(`Denied: ${denied.tool_name} ${short(file_path ?? command)}`);
}
console.log(`Finished: ${result.num_turns} turns, ${Math.round(result.duration_ms / 1000)} s`);

if (result.is_error || result.subtype !== "success") {
  console.error(`Claude stopped early (${result.subtype}): ${short(result.result)}`);
  process.exit(1);
}
