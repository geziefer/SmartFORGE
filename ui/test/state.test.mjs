import assert from "node:assert/strict";
import { test } from "node:test";
import { pace } from "../site/github.js";
import { lengthOf, SCENARIOS, simulate } from "../site/simulation.js";
import { formatDuration, pickRun, readCriteria, readReport, readRun, realRuns } from "../site/state.js";

const at = (scenario, seconds) => {
  const { run, jobs, comments } = simulate(scenario, seconds, 0);
  return { ...readRun(run, jobs), report: readReport(comments, run.id) };
};
const story = (scenario) => {
  const headlines = [];
  for (let second = 0; second <= lengthOf(scenario); second++) {
    const { headline } = at(scenario, second);
    if (headlines.at(-1) !== headline) headlines.push(headline);
  }
  return headlines;
};

test("a run with one repair round tells its story in order", () => {
  assert.deepEqual(story("second"), [
    "Heating up the forge",
    "Checking the ticket",
    "Preparing the workshop",
    "Claude is planning the change",
    "Claude is writing the code",
    "Running all tests and checks",
    "A second Claude is reviewing the code",
    "Claude is fixing the findings",
    "Running all tests and checks",
    "A second Claude is reviewing the code",
    "Claude is working on the change",
    "Testing again on a clean machine",
    "Merging the change",
    "Publishing the new version",
    "Writing the report",
    "The feature is live",
  ]);
});

test("the rounds show who sent the work back", () => {
  assert.deepEqual(at("second", 9999).rounds.map((round) => round.result), ["rejected", "approved", "unused"]);
  assert.deepEqual(at("clean", 9999).rounds.map((round) => round.result), ["approved", "unused", "unused"]);
  const stopped = at("stopped", 9999);
  assert.deepEqual(stopped.rounds.map((round) => round.result), ["rejected", "rejected", "rejected"]);
  assert.equal(stopped.rounds[1].checks.state, "objected");
  assert.equal(stopped.phase, "failed");
  assert.equal(stopped.merged, false);
  assert.equal(stopped.report.reasons.length, 1);
});

test("a stage never goes backwards", () => {
  for (const scenario of Object.keys(SCENARIOS)) {
    let before = 0;
    for (let second = 0; second <= lengthOf(scenario); second++) {
      const done = at(scenario, second).stages.filter((stage) => stage.state === "done").length;
      assert.ok(done >= before, `${scenario} at ${second}`);
      before = done;
    }
  }
});

test("published but unreported counts as live, merged but unpublished does not", () => {
  const job = (name, conclusion) => ({ name: `Factory / ${name}`, status: "completed", conclusion, steps: [] });
  const run = { display_title: "#3: A: b", status: "completed", conclusion: "failure", updated_at: "2026-01-01T00:00:00Z" };
  const before = [job("1 Intake", "success"), job("2 Build and review", "success"), job("3 Verify in a clean room", "success"), job("4 Merge", "success")];
  const live = readRun(run, [...before, job("5 Deploy / Build and publish", "success"), job("6 Report", "failure")]);
  assert.equal(live.phase, "done");
  assert.equal(live.title, "A: b");
  const unsure = readRun(run, [...before, job("5 Deploy / Build and publish", "failure"), job("6 Report", "success")]);
  assert.equal(unsure.headline, "Merged, but not confirmed live");
});

test("the right run is chosen", () => {
  const run = (id, status, conclusion = null) => ({ id, status, conclusion });
  const runs = realRuns([run(5, "completed", "skipped"), run(4, "pending"), run(3, "in_progress"), run(2, "completed", "success")]);
  assert.equal(pickRun(runs).id, 3);
  assert.equal(pickRun(runs.slice(2)).id, 2);
  assert.equal(pickRun([]), null);
});

test("criteria are read from both ticket formats", () => {
  const body = "### Acceptance criteria\r\n\r\n- AC1: One `x`\r\n- **AC2:** Two\nAC3: Three\nNot AC4: no";
  assert.deepEqual(readCriteria(body).map(({ id, text }) => `${id} ${text}`), ["AC1 One x", "AC2 Two", "AC3 Three"]);
  assert.deepEqual(readCriteria(null), []);
});

test("only the factory's comment on this very run counts", () => {
  const link = (id) => `[Full run](https://github.com/a/b/actions/runs/${id})`;
  const bot = { login: "github-actions[bot]" };
  const live = (site, id) => `The feature is live: ${site}\n\n| AC1 | Met | x |\n\n${link(id)}`;
  const comments = [
    { user: bot, body: live("https://old.example/", 1) },
    { user: bot, body: `SmartFORGE has started. ${link(12)}` },
    { user: bot, body: live("https://new.example/", 12) },
    { user: { login: "stranger" }, body: live("https://evil.example/", 12) },
  ];
  assert.deepEqual(readReport(comments, 12), { site: "https://new.example/", met: { AC1: true }, reasons: [] });
  assert.equal(readReport(comments.slice(0, 2), 12), null);
});

test("failed checks are named without reading their output as findings", () => {
  const body = [
    "The factory stopped. Nothing was merged or published.",
    "",
    "The automatic checks failed:",
    "",
    "```text",
    "- Expected",
    "+ Received",
    "```",
    "",
    "[See the run](https://github.com/a/b/actions/runs/5).",
  ].join("\n");
  const { reasons } = readReport([{ user: { login: "github-actions[bot]" }, body }], 5);
  assert.equal(reasons.length, 1);
  assert.match(reasons[0], /^The automatic checks still failed/);
});

test("polling without a token lasts through a run and an idle hour", () => {
  for (const running of [true, false]) {
    let remaining = 60;
    const reset = 3_600_000;
    let now = 0;
    while (now < (running ? 900_000 : reset)) {
      remaining--;
      assert.ok(remaining >= 0, `out of requests after ${now / 1000} s`);
      now += pace({ running, now, token: false, remaining, reset });
    }
    if (!running) assert.ok(remaining >= 20);
  }
  assert.equal(pace({ running: true, now: 0, token: true, remaining: 4000, reset: 1 }), 4000);
  assert.equal(pace({ running: true, now: 0, token: false, remaining: 0, reset: 60_000 }), 62_000);
});

test("durations", () => {
  assert.equal(formatDuration(581_000), "9:41");
  assert.equal(formatDuration(3_725_000), "1:02:05");
});
