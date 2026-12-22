// Invents a run in the same shape as GitHub's API, so the simulation exercises the real screen.

const BUILD = (rounds) => [
  ["Install", 38],
  ["Plan", 55],
  ...rounds.flatMap(({ make, checks, review }, index) => [
    [`Round ${index + 1} - ${index === 0 ? "Build" : "Fix"}`, make],
    [`Round ${index + 1} - Checks`, checks],
    ...(review ? [[`Round ${index + 1} - Review`, review]] : []),
  ]),
  ["Decision", 1],
];

const AFTER = [
  { name: "3 Verify in a clean room", steps: [["Run npm run verify", 48]] },
  { name: "4 Merge", steps: [["Open and merge the pull request", 14]] },
  { name: "5 Deploy / Build and publish", steps: [["Confirm that the new version is live", 52]] },
];
const INTAKE = { name: "1 Intake", steps: [["Check the specification", 12]] };
const REPORT = { name: "6 Report", steps: [["Report", 7]] };
const build = (rounds, failed = false) => ({ name: "2 Build and review", steps: BUILD(rounds), failed });

const CRITERIA = [
  "Actions that are due before today appear above all other actions",
  "Each overdue action shows how many days it is late",
  "With no overdue action, the list looks the same as before",
  "Completing an overdue action removes it from the top",
];

export const SCENARIOS = {
  second: {
    label: "Reviewer asks for a fix",
    jobs: [
      INTAKE,
      build([
        { make: 150, checks: 24, review: 58 },
        { make: 70, checks: 24, review: 45 },
      ]),
      ...AFTER,
      REPORT,
    ],
  },
  clean: {
    label: "Right the first time",
    jobs: [INTAKE, build([{ make: 150, checks: 24, review: 58 }]), ...AFTER, REPORT],
  },
  stopped: {
    label: "Not good enough, factory stops",
    jobs: [
      INTAKE,
      build(
        [
          { make: 140, checks: 24, review: 52 },
          { make: 75, checks: 24 },
          { make: 80, checks: 24, review: 50 },
        ],
        true,
      ),
      REPORT,
    ],
  },
};

const GAP = 5; // seconds until GitHub provides the next machine
const RUN_ID = 1;
const ISSUE = 7;

const total = (steps) => steps.reduce((sum, [, seconds]) => sum + seconds, 0);

export function lengthOf(scenario) {
  return SCENARIOS[scenario].jobs.reduce((sum, job) => sum + GAP + total(job.steps), 0) + 2;
}

/** The answers GitHub would give, the given number of seconds after the start. */
export function simulate(scenario, seconds, origin) {
  const at = (offset) => new Date(origin + offset * 1000).toISOString();
  const { jobs: script } = SCENARIOS[scenario];
  const jobs = [];
  let clock = 0;
  for (const { name, steps, failed } of script) {
    clock += GAP;
    if (seconds < clock) break;
    const start = clock;
    const end = start + total(steps);
    jobs.push({
      name: `Factory / ${name}`,
      status: seconds < end ? "in_progress" : "completed",
      conclusion: seconds < end ? null : failed ? "failure" : "success",
      started_at: at(start),
      completed_at: seconds < end ? null : at(end),
      steps: name.startsWith("2 ") ? buildSteps(steps, start, seconds, failed, at) : [],
    });
    clock = end;
  }
  const over = seconds >= lengthOf(scenario);
  const stopped = script.some((job) => job.failed);
  return {
    run: {
      id: RUN_ID,
      display_title: `#${ISSUE}: Show overdue actions first`,
      status: over ? "completed" : "in_progress",
      conclusion: over ? (stopped ? "failure" : "success") : null,
      run_started_at: at(0),
      html_url: null,
    },
    jobs,
    issue: { body: CRITERIA.map((text, index) => `- AC${index + 1}: ${text}`).join("\n") },
    comments: over ? [report(stopped)] : [],
  };
}

/** GitHub lists every step from the start and marks the ones it passes over as skipped. */
function buildSteps(steps, start, seconds, failed, at) {
  const names = ["Install", "Plan"];
  for (const round of [1, 2, 3]) {
    names.push(`Round ${round} - ${round === 1 ? "Build" : "Fix"}`, `Round ${round} - Checks`, `Round ${round} - Review`);
  }
  names.push("Decision");
  let clock = start;
  return names.map((name) => {
    const length = steps.find(([own]) => own === name)?.[1];
    const begin = clock;
    if (length) clock += length;
    if (seconds < begin) return { name, status: "pending", conclusion: null };
    if (!length) return { name, status: "completed", conclusion: "skipped" };
    if (seconds < clock) return { name, status: "in_progress", conclusion: null, started_at: at(begin) };
    const conclusion = failed && name === "Decision" ? "failure" : "success";
    return { name, status: "completed", conclusion, started_at: at(begin), completed_at: at(clock) };
  });
}

function report(stopped) {
  const rows = CRITERIA.map((_, index) => `| AC${index + 1} | Met | src/domain/actions.ts |`);
  const body = stopped
    ? [
        "The factory stopped. Nothing was merged or published.",
        "",
        "The reviewer rejected the change:",
        "",
        "- AC4 is not met: a completed action stays at the top until the page is reloaded",
      ]
    : ["The feature is live: https://example.com/", "", "| Criterion | Result | Evidence |", ...rows];
  return {
    user: { login: "github-actions[bot]" },
    body: [...body, "", `[Full run](https://example.com/actions/runs/${RUN_ID})`].join("\n"),
  };
}
