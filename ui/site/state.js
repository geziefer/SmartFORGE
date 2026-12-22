// Turns the answers of GitHub's API into what the screen shows. No network, no page:
// live runs and simulated runs both go through these functions.
// The job and step names are a contract with .github/workflows/factory.yml, see docs/run-status.md.

export const STAGES = [
  { number: 1, name: "Check ticket" },
  { number: 2, name: "Build and review" },
  { number: 3, name: "Test again" },
  { number: 4, name: "Merge" },
  { number: 5, name: "Publish" },
  { number: 6, name: "Report" },
];

const STAGE_TEXT = {
  1: "Checking the ticket",
  2: "Preparing the workshop",
  3: "Testing again on a clean machine",
  4: "Merging the change",
  5: "Publishing the new version",
  6: "Writing the report",
};

const time = (value) => (value ? Date.parse(value) : null);

/** waiting, active, done, skipped or failed */
function stateOf(item) {
  if (!item) return "waiting";
  if (item.status === "in_progress") return "active";
  if (item.status !== "completed") return "waiting";
  if (item.conclusion === "success") return "done";
  return item.conclusion === "skipped" ? "skipped" : "failed";
}

function timed(item) {
  const state = stateOf(item);
  const ran = state !== "waiting" && state !== "skipped";
  return {
    state,
    start: ran ? time(item.started_at) : null,
    end: ran && state !== "active" ? time(item.completed_at) : null,
  };
}

/** Jobs are called "Factory / 1 Intake" and "Factory / 5 Deploy / Build and publish". */
function findJob(jobs, number) {
  const pattern = new RegExp(`(^|/ )${number} `);
  const matches = jobs.filter((job) => pattern.test(job.name));
  return matches.find((job) => job.conclusion !== "skipped") ?? matches[0];
}

/** Checks and reviews that find problems still succeed, so their verdict shows in what follows. */
function readRounds(steps) {
  const step = (name) => timed(steps.find((entry) => entry.name === name));
  return [1, 2, 3].map((number) => {
    const make = step(`Round ${number} - ${number === 1 ? "Build" : "Fix"}`);
    const checks = step(`Round ${number} - Checks`);
    const review = step(`Round ${number} - Review`);
    const next = number < 3 ? step(`Round ${number + 1} - Fix`).state : step("Decision").state;
    const nextRan = number < 3 ? ["active", "done", "failed"].includes(next) : next === "failed";
    const settled = number < 3 ? next === "skipped" : next === "done";

    let result = "waiting";
    if (make.state === "skipped") result = "unused";
    else if ([make, checks, review].some((part) => part.state === "failed")) result = "failed";
    else if (checks.state === "done" && review.state === "skipped") {
      checks.state = "objected";
      result = "rejected";
    } else if (review.state === "done" && nextRan) {
      review.state = "objected";
      result = "rejected";
    } else if (review.state === "done" && settled) result = "approved";
    else if (make.state !== "waiting") result = "active";
    return { number, make, checks, review, result };
  });
}

function describeBuild(plan, rounds) {
  if (plan.state === "active") return "Claude is planning the change";
  for (const { number, make, checks, review } of rounds) {
    if (make.state === "active") return number === 1 ? "Claude is writing the code" : "Claude is fixing the findings";
    if (checks.state === "active") return "Running all tests and checks";
    if (review.state === "active") return "A second Claude is reviewing the code";
  }
  return plan.state === "waiting" ? STAGE_TEXT[2] : "Claude is working on the change";
}

export function parseTitle(run) {
  const text = run.display_title ?? "";
  const match = /^#(\d+):\s*(.*)$/.exec(text);
  return match ? { issue: Number(match[1]), title: match[2] } : { issue: null, title: text };
}

/**
 * phase: idle, waiting, running, done, failed or cancelled
 */
export function readRun(run, jobs = []) {
  const stages = STAGES.map((stage) => {
    const job = findJob(jobs, stage.number);
    return { ...stage, ...timed(job) };
  });
  const steps = findJob(jobs, 2)?.steps ?? [];
  const plan = timed(steps.find((step) => step.name === "Plan"));
  const rounds = readRounds(steps);
  if (!run) return { phase: "idle", stages, plan, rounds, headline: "", start: null, end: null };

  const { issue, title } = parseTitle(run);
  const completed = run.status === "completed";
  const merged = stages[3].state === "done";
  const live = stages[4].state === "done";
  const broken = stages.slice(0, 5).find((stage) => stage.state === "failed");

  let phase = "running";
  if (completed && run.conclusion === "cancelled") phase = "cancelled";
  // The feature counts as live when it is published, even if only the report went wrong.
  else if (completed) phase = live ? "done" : "failed";
  else if (broken) phase = "failed";
  else if (jobs.length === 0) phase = "waiting";

  let headline = "";
  if (phase === "waiting") {
    headline = run.status === "pending" ? "Waiting for the previous feature" : "Heating up the forge";
  } else if (phase === "running") {
    const current = stages.find((stage) => !["done", "failed"].includes(stage.state)) ?? stages[5];
    // Between two jobs GitHub needs a moment to hand out a new machine.
    if (current.state !== "active") current.state = "starting";
    headline = current.number === 2 ? describeBuild(plan, rounds) : STAGE_TEXT[current.number];
  } else if (phase === "done") headline = "The feature is live";
  else if (phase === "cancelled") headline = "The run was cancelled";
  else headline = merged ? "Merged, but not confirmed live" : "The factory stopped";

  const ends = jobs.map((job) => time(job.completed_at)).filter(Boolean);
  return {
    phase,
    id: run.id,
    issue,
    title,
    url: run.html_url,
    stages,
    plan,
    rounds,
    headline,
    merged,
    start: time(run.run_started_at ?? run.created_at),
    end: completed ? (ends.length ? Math.max(...ends) : time(run.updated_at)) : null,
  };
}

/** Runs caused by other labels are skipped at once. */
export const realRuns = (runs) => runs.filter((run) => run.conclusion !== "skipped");

/** The run that is being worked on, else the one that waits, else the newest finished one. */
export function pickRun(runs) {
  return (
    runs.find((run) => run.status === "in_progress") ??
    runs.findLast((run) => run.status !== "completed") ??
    runs[0] ??
    null
  );
}

export function readCriteria(body) {
  const criteria = [];
  for (const line of (body ?? "").split(/\r?\n/)) {
    const match = /^\s*(?:[-*]\s+)?\**(AC\d+)\**\s*:\s*\**\s*(\S.*)$/i.exec(line);
    if (match) criteria.push({ id: match[1].toUpperCase(), text: match[2].replace(/[*`]/g, "") });
  }
  return criteria;
}

/** Anyone can comment in a public repository, so only the factory's own comments count. */
export function readReport(comments, runId) {
  const comment = comments.findLast(
    ({ user, body }) =>
      user?.login === "github-actions[bot]" &&
      new RegExp(`/actions/runs/${runId}\\b`).test(body) &&
      !/has started\./.test(body.split("\n")[0]),
  );
  if (!comment) return null;
  // The output of failed checks comes as a code block. It may contain lines that look like findings.
  const lines = comment.body.replace(/^```[\s\S]*?(^```|$(?![\s\S]))/gm, "").split(/\r?\n/);
  const met = {};
  for (const line of lines) {
    const row = /^\|\s*(AC\d+)\s*\|\s*(Met|Not met)\s*\|/i.exec(line);
    if (row) met[row[1].toUpperCase()] = row[2].toLowerCase() === "met";
  }
  const reasons = lines.filter((line) => /^- /.test(line)).map((line) => line.slice(2).replace(/[*`]/g, ""));
  if (lines.some((line) => line.startsWith("The automatic checks failed:"))) {
    reasons.push("The automatic checks still failed in the last round. The run on GitHub shows the details.");
  }
  return {
    site: /^The feature is live: (https:\/\/\S+)/.exec(comment.body)?.[1] ?? null,
    met,
    reasons,
  };
}

export function formatDuration(milliseconds) {
  const seconds = Math.max(0, Math.round(milliseconds / 1000));
  const minutes = Math.floor(seconds / 60);
  const rest = String(seconds % 60).padStart(2, "0");
  if (minutes < 60) return `${minutes}:${rest}`;
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:${rest}`;
}
