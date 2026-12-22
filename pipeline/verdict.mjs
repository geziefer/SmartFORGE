// Turns the review into a decision. The reviewer reports facts, this script decides:
// every criterion of the specification must be met and nothing may block.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { criteriaIds } from "./spec.mjs";

const review = JSON.parse(readFileSync(".factory/factory-review.json", "utf8")).structured_output;
if (!review) {
  console.error("The reviewer returned no valid review.");
  process.exit(1);
}

const spec = readFileSync(".factory/spec.md", "utf8").replace(/\r\n/g, "\n");
const findings = [...review.blocking_issues];
const table = ["| Criterion | Result | Evidence |", "| --- | --- | --- |"];

for (const id of criteriaIds(spec)) {
  const results = review.criteria.filter((entry) => entry.id.toUpperCase() === id);
  const met = results.length > 0 && results.every((entry) => entry.met);
  const evidence = results.map((entry) => entry.evidence).join("; ") || "Not reviewed";
  if (!met) findings.push(`${id} is not met: ${evidence}`);
  const cell = evidence.replaceAll("|", "\\|").replace(/\s+/g, " ");
  table.push(`| ${id} | ${met ? "Met" : "Not met"} | ${cell} |`);
}

const approved = findings.length === 0;
const report = [`**Review: ${approved ? "approved" : "changes requested"}.** ${review.summary}`, "", ...table];
if (!approved) {
  const list = findings.map((finding) => `- ${finding}`).join("\n");
  report.push("", "Findings:", "", list);
  writeFileSync(".factory/feedback.md", `The reviewer rejected the change:\n\n${list}\n`);
}
writeFileSync(".factory/review.md", `${report.join("\n")}\n`);

console.log(report.join("\n"));
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report.join("\n")}\n\n`);
}
if (approved && process.env.GITHUB_ENV) appendFileSync(process.env.GITHUB_ENV, "APPROVED=true\n");
