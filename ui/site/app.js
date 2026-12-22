import { GitHub } from "./github.js";
import { formatDuration, parseTitle, pickRun, readCriteria, readReport, readRun, realRuns } from "./state.js";
import { lengthOf, SCENARIOS, simulate } from "./simulation.js";
import { sparkFrom } from "./sparks.js";

const $ = (selector) => document.querySelector(selector);
const RECENT = 60 * 60_000;

/** Builds an element. Text is always set as text, because tickets can contain anything. */
function make(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
}

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

/** Replaces the content only when it changed, so nothing flickers or loses the focus. */
function fill(element, data, build) {
  const key = JSON.stringify(data);
  if (element.dataset.key === key) return;
  element.dataset.key = key;
  element.replaceChildren(...build());
}

// ---------------------------------------------------------------- settings

const settings = { name: "MOMENTUM", repository: "geziefer/MOMENTUM" };
try {
  Object.assign(settings, JSON.parse(localStorage.getItem("smartforge")));
} catch {
  // Unreadable settings: keep the defaults
}
// The product's own site shares this web address, so the token stays within this tab.
let github = new GitHub(settings.repository, sessionStorage.getItem("smartforge-token"));

// ---------------------------------------------------------------- live data

let live = { runs: [], jobs: [], run: null, issue: null, report: undefined, error: null, checked: null };
let pinned = null;
let left = null; // the run the viewer left for the start screen
let timer = 0;
let nextCheck = 0;
let polling = 0; // counts up, so that an outdated answer is dropped

async function load(id) {
  const runs = realRuns(await github.runs());
  const active = pickRun(runs);
  if (pinned && active && active.status !== "completed" && active.id !== left) pinned = null;
  const run = runs.find((entry) => entry.id === pinned) ?? active;
  const same = run && live.run?.id === run.id && live.run.run_attempt === run.run_attempt;
  const next = { runs, run, jobs: [], issue: same ? live.issue : null, report: same ? live.report : undefined };
  if (run) {
    const finished = run.status === "completed" && same && live.run.status === "completed";
    next.jobs = finished ? live.jobs : await github.jobs(run.id);
    const { issue } = parseTitle(run);
    if (issue && !next.issue) next.issue = await github.issue(issue);
    // undefined: not asked yet, null: the factory left no report
    if (issue && next.report === undefined && run.status === "completed") {
      const comments = await github.comments(issue, run.run_started_at ?? run.created_at);
      next.report = readReport(comments, run.id);
    }
  }
  if (id === polling) live = { ...next, error: null, checked: Date.now() };
}

/** While a run is going on, its jobs tell everything. That is one request instead of two. */
async function follow(id) {
  const jobs = await github.jobs(live.run.id);
  if (id !== polling) return;
  live = { ...live, jobs, error: null, checked: Date.now() };
  const report = jobs.find((job) => /\/ 6 /.test(job.name));
  if (report?.status === "completed" || jobs.every((job) => job.status === "completed")) await load(id);
}

async function poll() {
  clearTimeout(timer);
  const id = ++polling;
  const wanted = pinned === null || pinned === live.run?.id;
  const following = wanted && live.run?.status === "in_progress" && live.issue && live.jobs.length > 0;
  try {
    await (following ? follow(id) : load(id));
  } catch (error) {
    if (id !== polling) return;
    if (error.kind === "token") {
      sessionStorage.removeItem("smartforge-token");
      github = new GitHub(settings.repository, null);
    }
    if (!error.kind) console.error(error);
    live = { ...live, error: { kind: error.kind, message: error.kind ? error.message : "Unexpected answer" } };
  }
  if (id !== polling || simulation) return;
  schedule();
  render();
}

function schedule() {
  clearTimeout(timer);
  const wait = github.pause(Boolean(live.run) && live.run.status !== "completed");
  nextCheck = Date.now() + wait;
  timer = setTimeout(() => {
    // A screen nobody looks at does not use up requests.
    if (document.hidden) schedule();
    else poll();
  }, wait);
}

function restart() {
  live = { runs: [], jobs: [], run: null, issue: null, report: undefined, error: null, checked: null };
  pinned = null;
  left = null;
  render();
  poll();
}

/** Shows the start screen, whatever is going on. The next run appears by itself again. */
function goHome() {
  left = pickRun(live.runs)?.id ?? null;
  const reload = pinned !== null;
  pinned = null;
  if (reload) live = { ...live, run: null, jobs: [], issue: null, report: undefined };
  if (simulation) endSimulation();
  else {
    render();
    if (reload && !blocked()) poll();
  }
}

const blocked = () => github.remaining === 0 && github.reset > Date.now();

// A run is started in another tab or window, so look again on the way back.
function lookAgain() {
  const recent = live.checked && Date.now() - live.checked < 10_000;
  if (!document.hidden && !simulation && !blocked() && !recent) poll();
}
document.addEventListener("visibilitychange", lookAgain);
addEventListener("focus", lookAgain);

// ---------------------------------------------------------------- simulation

let simulation = null;

function startSimulation(scenario = "second") {
  clearTimeout(timer);
  polling++;
  simulation = { scenario, seconds: 0, playing: true, last: performance.now(), origin: Date.now() };
  $("#sim-scenario").value = scenario;
  $("#sim-position").max = lengthOf(scenario);
  render();
}

function endSimulation() {
  simulation = null;
  history.replaceState(null, "", location.pathname);
  render();
  if (blocked()) schedule();
  else poll();
}

function advanceSimulation() {
  const now = performance.now();
  if (simulation.playing) {
    simulation.seconds += ((now - simulation.last) / 1000) * Number($("#sim-speed").value);
    simulation.seconds = Math.min(simulation.seconds, lengthOf(simulation.scenario));
  }
  simulation.last = now;
}

// ---------------------------------------------------------------- the screen

function current() {
  if (simulation) {
    const { scenario, seconds, origin } = simulation;
    const { run, jobs, issue, comments } = simulate(scenario, seconds, origin);
    const report = readReport(comments, run.id);
    return { now: origin + seconds * 1000, state: readRun(run, jobs), issue, report, runs: [] };
  }
  const now = Date.now();
  let state = readRun(live.run, live.jobs);
  const old = state.end && now - state.end > RECENT;
  if (live.run && live.run.id !== pinned && (old || live.run.id === left)) state = readRun(null);
  return { now, state, issue: live.issue, report: live.report, runs: live.runs };
}

const took = ({ start, end }, now) => (start ? formatDuration((end ?? now) - start) : "");

const STATE_WORDS = {
  waiting: "",
  starting: "Starting",
  active: "Working",
  done: "Done",
  skipped: "Not reached",
  failed: "Stopped",
  objected: "Found problems",
};

for (const number of [1, 2, 3, 4, 5, 6]) {
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  icon.setAttribute("aria-hidden", "true");
  use.setAttribute("href", `#icon-${number}`);
  icon.append(use);
  $("#stages").append(
    make("li", {}, make("span", { class: "station" }, icon), make("b"), make("span", { class: "note" })),
  );
}

function renderStages(stages, now, ended) {
  stages.forEach((stage, index) => {
    const element = $("#stages").children[index];
    element.dataset.state = stage.state;
    setText(element.querySelector("b"), stage.name);
    const word = stage.state === "waiting" && ended ? STATE_WORDS.skipped : STATE_WORDS[stage.state];
    const showTime = ["active", "done", "failed"].includes(stage.state);
    setText(element.querySelector(".note"), [word, showTime && took(stage, now)].filter(Boolean).join(" "));
  });
}

const roundTitle = { approved: "Approved", rejected: "Sent back", failed: "Stopped", active: "In progress" };

function renderRounds({ plan, rounds, phase }, now) {
  const step = (name, who, part) => ({ name, who, state: part.state, time: took(part, now) });
  const groups = [
    { title: "Plan", result: "", note: "", steps: [step("Plan", "Claude, planner", plan)] },
    ...rounds.map(({ number, make: work, checks, review, result }) => ({
      title: `Round ${number}`,
      result,
      note: roundTitle[result] ?? (number > 1 && phase !== "failed" ? (result === "unused" ? "Not needed" : "If needed") : ""),
      steps: [
        step(number === 1 ? "Build" : "Fix", "Claude, developer", work),
        step("Tests and checks", "Script", checks),
        step("Review", "Claude, reviewer", review),
      ],
    })),
  ];
  // The structure is rebuilt when a state changes. The times tick in place.
  const shape = groups.map(({ steps, ...group }) => ({ ...group, steps: steps.map(({ name, state }) => [name, state]) }));
  fill($("#rounds"), shape, () =>
    groups.map(({ title, result, note, steps }) =>
      make(
        "div",
        { class: "round", "data-result": result },
        make("h4", {}, title, " ", make("span", {}, note)),
        make(
          "ul",
          {},
          ...steps.map(({ name, who, state }) =>
            make(
              "li",
              { "data-state": state },
              make("i"),
              make("span", {}, make("b", {}, name), make("small", {}, state === "objected" ? STATE_WORDS.objected : who)),
              make("time"),
            ),
          ),
        ),
      ),
    ),
  );
  const times = groups.flatMap(({ steps }) => steps.map((entry) => entry.time));
  $("#rounds")
    .querySelectorAll("time")
    .forEach((element, index) => setText(element, times[index]));
}

/** The ticket during a run, the reasons after a stop, earlier features while idle. */
function renderSide({ phase }, issue, report, runs) {
  const list = $("#side-list");
  if (phase === "idle") {
    const past = runs.slice(0, 5);
    setText($("#side-title"), "Forged so far");
    fill(list, ["past", past.map((run) => [run.id, run.conclusion])], () =>
      past.length === 0
        ? [make("li", { class: "empty" }, "Nothing yet. The first feature will appear here.")]
        : past.map((run) => {
            const button = make("button", { type: "button" }, parseTitle(run).title);
            button.addEventListener("click", () => {
              if (run.id === left) left = null;
              pinned = run.id;
              poll();
            });
            const day = new Date(run.run_started_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
            const running = run.status !== "completed";
            const good = run.conclusion === "success";
            const word = running ? "In progress" : good ? "Live" : "Stopped";
            return make("li", { "data-met": running ? "" : good }, make("i"), make("span", {}, button, make("small", {}, `${word}, ${day}`)));
          }),
    );
    return;
  }
  if (phase === "failed" && report?.reasons.length) {
    setText($("#side-title"), "Why it stopped");
    fill(list, ["reasons", report.reasons], () =>
      report.reasons.slice(0, 4).map((reason) => make("li", { "data-met": false }, make("i"), make("span", {}, reason))),
    );
    return;
  }
  const criteria = readCriteria(issue?.body);
  setText($("#side-title"), "What the ticket asks for");
  fill(list, ["criteria", criteria, report?.met], () =>
    criteria.length === 0
      ? [make("li", { class: "empty" }, issue ? "The ticket lists no criteria." : "Loading the ticket")]
      : criteria.map(({ id, text }) => make("li", { "data-met": report?.met[id] ?? "" }, make("i"), make("span", {}, text))),
  );
}

function renderHero({ phase, headline, issue, title, url, start, end, merged, id }, report, now) {
  const name = settings.name;
  const loading = !simulation && !live.checked;
  setText($("#feature"), phase === "idle" ? "" : `${issue ? `Ticket ${issue}: ` : ""}${title}`);
  setText($("#headline"), loading ? (live.error ? "No live data yet" : "Connecting to GitHub") : phase === "idle" ? `Ready to forge ${name}` : headline);

  let detail = "";
  if (phase === "idle" && !loading) detail = "Give a ticket the label factory:go, and the factory does the rest.";
  if (phase === "done") detail = `Built, reviewed and published in ${formatDuration(end - start)} minutes, without a person in between.`;
  if (phase === "failed" && !merged) detail = `Nothing was merged or published. ${name} is unchanged.`;
  if (phase === "failed" && merged) detail = "The change is in the code, but the new version did not show up in time.";
  setText($("#detail"), detail);

  const primary = $("#primary");
  let target = null;
  if (phase === "idle" && !loading) target = [`Open the tickets of ${name}`, `https://github.com/${settings.repository}/issues`];
  // The number makes the browser load the new version instead of a stored one.
  if (phase === "done" && report?.site && !simulation) target = [`Open ${name}`, `${report.site}?run=${id}`];
  primary.hidden = !target && !(phase === "done" && simulation);
  if (target) {
    setText(primary, target[0]);
    primary.href = target[1];
  } else if (!primary.hidden) {
    setText(primary, `Open ${name} (not in the simulation)`);
    primary.removeAttribute("href");
  }

  $("#run-link").hidden = !url;
  if (url) $("#run-link").href = url;
  $("#back").hidden = !pinned || Boolean(simulation);

  $("#clock").hidden = !start;
  if (start) {
    setText($("#clock b"), formatDuration((end ?? now) - start));
    setText($("#clock span"), end ? "minutes in total" : "minutes since the start");
  }
}

function renderConnection() {
  const { error, checked } = live;
  const clock = (value) => new Date(value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  let kind = "live";
  let text;
  if (blocked()) {
    kind = "problem";
    text = `GitHub's hourly limit is used up. Updates continue at ${clock(github.reset)}, or now with a token.`;
  } else if (error) {
    kind = "problem";
    text = `${error.message}. ${checked ? `Showing the state of ${clock(checked)}. ` : ""}Trying again shortly.`;
  } else if (!checked) text = "Connecting";
  else {
    const wait = Math.max(0, Math.ceil((nextCheck - Date.now()) / 1000));
    text = github.token ? "Live from GitHub" : `Live from GitHub, next update in ${wait} s`;
  }
  $("#connection").dataset.kind = kind;
  setText($("#connection span"), text);
  $("#faster").hidden = Boolean(github.token);
  $("#refresh").disabled = blocked();
}

function render() {
  if (simulation) advanceSimulation();
  const { now, state, issue, report, runs } = current();
  document.body.dataset.phase = state.phase;
  document.body.classList.toggle("simulated", Boolean(simulation));
  document.title = `${simulation ? "SIMULATION: " : ""}${state.headline || "Ready"} | SmartFORGE`;

  $("#simulation").hidden = !simulation;
  if (simulation) {
    if (simulation.seconds >= lengthOf(simulation.scenario)) simulation.playing = false;
    const over = simulation.seconds >= lengthOf(simulation.scenario);
    setText($("#sim-play"), simulation.playing ? "Pause" : over ? "Start again" : "Continue");
    $("#sim-position").value = simulation.seconds;
  }

  setText($("#product b"), settings.name);
  $("#product-logo").hidden = settings.repository.split("/")[1]?.toUpperCase() !== "MOMENTUM";
  renderHero(state, report, now);
  renderStages(state.stages, now, ["done", "failed", "cancelled"].includes(state.phase));
  renderRounds(state, now);
  renderSide(state, issue, report, runs);
  if (!simulation) renderConnection();
  for (const id of ["#connection", "#refresh", "#sim-start"]) $(id).hidden = Boolean(simulation);
  if (simulation) $("#faster").hidden = true;

  const paused = simulation && !simulation.playing;
  const working = state.phase === "running" && !paused;
  sparkFrom(working ? $('#stages [data-state="active"] .station') : null);
}

// ---------------------------------------------------------------- controls

$("#sim-scenario").append(...Object.entries(SCENARIOS).map(([value, { label }]) => make("option", { value }, label)));
$("#sim-start").addEventListener("click", () => startSimulation());
$("#sim-exit").addEventListener("click", endSimulation);
$("#sim-scenario").addEventListener("change", (event) => startSimulation(event.target.value));
$("#sim-play").addEventListener("click", () => {
  if (simulation.seconds >= lengthOf(simulation.scenario)) startSimulation(simulation.scenario);
  else simulation.playing = !simulation.playing;
  render();
});
$("#sim-position").addEventListener("input", (event) => {
  simulation.seconds = Number(event.target.value);
  simulation.last = performance.now();
  render();
});

$("#home").addEventListener("click", goHome);
$("#refresh").addEventListener("click", poll);
$("#back").addEventListener("click", () => {
  pinned = null;
  poll();
});

const dialog = $("#settings");
const form = dialog.querySelector("form");
function openSettings(field) {
  form.elements.name.value = settings.name;
  form.elements.repository.value = settings.repository;
  form.elements.token.value = github.token ?? "";
  dialog.returnValue = "";
  dialog.showModal();
  form.elements[field].select();
}
$("#product").addEventListener("click", () => openSettings("name"));
$("#faster").addEventListener("click", () => openSettings("token"));
dialog.addEventListener("close", () => {
  if (dialog.returnValue !== "save") return;
  settings.name = form.elements.name.value.trim();
  settings.repository = form.elements.repository.value.trim();
  const token = form.elements.token.value.trim();
  form.elements.token.value = "";
  localStorage.setItem("smartforge", JSON.stringify(settings));
  if (token) sessionStorage.setItem("smartforge-token", token);
  else sessionStorage.removeItem("smartforge-token");
  if (github.repository !== settings.repository || (github.token ?? "") !== token) {
    github = new GitHub(settings.repository, token || null);
    if (!simulation) restart();
  }
  render();
});

setInterval(render, 250);
const wanted = new URLSearchParams(location.search).get("simulate");
if (wanted !== null) startSimulation(wanted in SCENARIOS ? wanted : "second");
else restart();
