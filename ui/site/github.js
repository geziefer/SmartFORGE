// Reads the public API of GitHub. Without a token it allows 60 requests per hour for each
// IP address, with a token 5,000. The pace follows what is left, so a run never goes dark.

const API = "https://api.github.com";
const RESERVE = 4;
const RUN_LENGTH = 15 * 60_000;

export class GitHubError extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind;
  }
}

export class GitHub {
  constructor(repository, token) {
    this.repository = repository;
    this.token = token;
    this.remaining = null;
    this.reset = 0;
  }

  async get(path) {
    const headers = { Accept: "application/vnd.github+json" };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    let response;
    try {
      // "no-cache" asks GitHub every time, but lets the browser reuse an unchanged answer.
      response = await fetch(`${API}/repos/${this.repository}${path}`, {
        headers,
        cache: "no-cache",
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new GitHubError("offline", "No contact with GitHub");
    }
    const remaining = response.headers.get("x-ratelimit-remaining");
    if (remaining !== null) {
      this.remaining = Number(remaining);
      this.reset = Number(response.headers.get("x-ratelimit-reset")) * 1000;
    }
    if (response.ok) return response.json();
    if (response.status === 401) throw new GitHubError("token", "GitHub refused the token");
    const wait = Number(response.headers.get("retry-after"));
    if (this.remaining === 0 || wait || response.status === 429) {
      if (this.remaining !== 0) this.reset = Date.now() + (wait || 60) * 1000;
      this.remaining = 0;
      throw new GitHubError("limit", "GitHub's hourly limit is used up");
    }
    if (response.status === 404) throw new GitHubError("missing", `Nothing found at ${this.repository}`);
    throw new GitHubError("other", `GitHub answered with error ${response.status}`);
  }

  runs() {
    return this.get("/actions/workflows/factory.yml/runs?per_page=30").then((data) => data.workflow_runs);
  }
  jobs(run) {
    return this.get(`/actions/runs/${run}/jobs?per_page=100`).then((data) => data.jobs);
  }
  issue(number) {
    return this.get(`/issues/${number}`);
  }
  comments(number, since) {
    return this.get(`/issues/${number}/comments?per_page=100&since=${encodeURIComponent(since)}`);
  }

  /** Milliseconds until the next request. */
  pause(running, now = Date.now()) {
    return pace({ running, now, token: Boolean(this.token), remaining: this.remaining, reset: this.reset });
  }
}

export function pace({ running, now, token, remaining, reset }) {
  const untilReset = Math.max(0, reset - now);
  if (remaining === 0 && untilReset > 0) return untilReset + 2000;
  if (token) return running ? 4000 : 8000;
  if (remaining === null || untilReset === 0) return running ? 15_000 : 60_000;
  if (running) {
    const horizon = Math.min(untilReset, RUN_LENGTH);
    return Math.max(15_000, horizon / Math.max(1, remaining - RESERVE));
  }
  // While idle, keep about half of the hour's requests for a run that may start.
  if (remaining <= 25) return Math.min(untilReset + 2000, 300_000);
  return Math.min(120_000, Math.max(60_000, untilReset / (remaining - 25)));
}
