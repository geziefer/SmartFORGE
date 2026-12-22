# How to read the state of a run

The control screen needs no backend. GitHub already records every job and step of a run, and a browser can read them through the REST API. **The job and step names in `.github/workflows/factory.yml` are the contract.**

## Requests

All paths start with `https://api.github.com/repos/geziefer/MOMENTUM`.

| Need | Request |
| --- | --- |
| Tickets and their state | `GET /issues?state=all&labels=factory:done`, or `factory:running`, `factory:failed` |
| Latest runs | `GET /actions/workflows/factory.yml/runs?per_page=10` |
| Stages of one run | `GET /actions/runs/{run_id}/jobs?per_page=100` |
| Result with plan and review | `GET /pulls?state=closed&per_page=10`, branch `factory/issue-{number}-run-{run_id}-{attempt}` |
| Start a run | `POST /issues/{number}/labels` with `{"labels":["factory:go"]}` |

The title of a run is `#{number}: {issue title}`. Runs with the conclusion `skipped` were caused by other labels, so leave them out.

## Request limit

Without a token, GitHub allows 60 requests per hour for each IP address, shared by everybody in the same office network. With a token it is 5,000. To follow a run live, let the user enter a fine-grained token that is limited to MOMENTUM, keep it only in that browser, and poll the jobs every 5 seconds. Without a token, the control screen adapts to the remaining requests and polls every 15 seconds at best.

- Watching needs the token permission "Actions: read", and "Pull requests: read" for plan and review.
- Starting a run also needs "Issues: write". The token must belong to the repository owner, because SmartFORGE ignores everybody else.

Never put a token into the code or the repository.

## Stages

A job has a `status` (`queued`, `in_progress`, `completed`) and then a `conclusion` (`success`, `failure`, `cancelled`, `skipped`). Its steps have the same fields.

| Job name | Meaning |
| --- | --- |
| `Factory / 1 Intake` | The ticket is checked |
| `Factory / 2 Build and review` | Claude works, see the steps below |
| `Factory / 3 Verify in a clean room` | All checks run again on a fresh machine |
| `Factory / 4 Merge` | The pull request is opened and merged |
| `Factory / 5 Deploy / Build and publish` | The new version goes live |
| `Factory / 6 Report` | The result is written to the ticket |

Match on the number and text after `Factory / `. Jobs can be missing from the answer until the run reaches them.

Steps of `2 Build and review` that matter:

| Step name | Role |
| --- | --- |
| `Plan` | Planner |
| `Round 1 - Build` | Developer |
| `Round 1 - Checks`, `Round 2 - Checks`, `Round 3 - Checks` | Automatic checks |
| `Round 1 - Review`, `Round 2 - Review`, `Round 3 - Review` | Reviewer |
| `Round 2 - Fix`, `Round 3 - Fix` | Developer |
| `Decision` | Fails if no round was approved |

Checks and reviews that find problems still have the conclusion `success`, because finding problems is their job. Read the result from what follows:

- `Round N - Review` is `skipped` and no earlier round was approved: the checks of round N failed.
- `Round N+1 - Fix` runs: round N was rejected.
- `Round N+1 - Fix` is `skipped`: the work was approved in round N or earlier.
- For round 3, `Decision` gives the result.

## Outcome

- **Live:** `5 Deploy` has the conclusion `success`. The page is https://geziefer.github.io/MOMENTUM/.
- **Stopped:** any job has the conclusion `failure`. The reason is in the last comment on the ticket.

## Comments on the ticket

The control screen also reads the comments that `github-actions[bot]` writes. Each one links to its run (`/actions/runs/{run_id}`).

| Comment starts with | Contains |
| --- | --- |
| `SmartFORGE has started.` | The link to the run |
| `The feature is live: {url}` | The criteria as table rows, `| AC1 | Met | evidence |` |
| `The factory stopped.` | The reason, if there is one: findings of the ticket check or the reviewer as `- ` list lines, or the output of failed checks in a code block |
| `The change was merged, but publishing it was not confirmed.` | The link to the run |
