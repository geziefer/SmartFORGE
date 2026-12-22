// Refuses a specification the factory could not build without questions:
// node check-spec.mjs <spec.md>
import { readFileSync } from "node:fs";
import { criteriaIds } from "./spec.mjs";

const spec = readFileSync(process.argv[2], "utf8").replace(/\r\n/g, "\n");
const problems = [];

for (const heading of ["Goal", "Acceptance criteria", "Out of scope"]) {
  const body = spec.split(new RegExp(`^#+\\s*${heading}\\s*$`, "im"))[1]?.split(/^#+\s/m)[0];
  if (!body?.trim()) problems.push(`The section "${heading}" is missing or empty.`);
}

const ids = criteriaIds(spec);
if (ids.length === 0) problems.push('There are no criteria written as "- AC1: ...".');
if (ids.length > 6) problems.push(`There are ${ids.length} criteria. Split the feature, six is the limit.`);
if (new Set(ids).size < ids.length) problems.push("Two criteria share the same id.");

if (problems.length > 0) {
  console.log(problems.map((problem) => `- ${problem}`).join("\n"));
  process.exit(1);
}
console.log(`Specification accepted: ${ids.join(", ")}`);
