# How SmartFORGE works

SmartFORGE is the factory, MOMENTUM is the product it forges. You describe a feature as a GitHub issue and add the label `factory:go`. That label is the last human step. The factory then plans, builds, reviews, merges and publishes the feature, and reports back in the issue.

## Two repositories

| | SmartFORGE (factory) | MOMENTUM (product) |
| --- | --- | --- |
| Holds | Pipeline, AI roles, their procedures, permissions, hooks and quality checks | The app, its tickets, its CLAUDE.md and its coding rules |
| Knows | How to build a feature | What this product is and how its code should look |
| Changed by | A person | The factory, but only inside `src/`, and people |

The product has a small workflow that calls the factory when an issue gets the label. The factory then runs **in the context of the product**: with the product's issue, secrets, permissions and website. This is why the secret and the settings for building features belong to MOMENTUM.

On the temporary machine, both repositories lie side by side in the folders `product` and `factory`. Claude works in `product` and can read `factory`, but it cannot change it.

## The path of a feature

| Job in GitHub Actions | What happens | Who decides |
| --- | --- | --- |
| 1 Intake | Checks that the owner started the run and that the specification has a goal, numbered criteria and limits | Script |
| 2 Build and review | Claude plans, builds and reviews, in up to three rounds | Claude works, scripts decide |
| 3 Verify in a clean room | Applies the change to a fresh checkout and runs every check again, without Claude | Script |
| 4 Merge | Opens a pull request with plan and review, then merges it | Script |
| 5 Deploy | Publishes to GitHub Pages and waits until the new version is really live | Script |
| 6 Report | Comments the result in the issue and closes it, or explains why the factory stopped | Script |

A round is build, automatic checks, then review. If the checks fail or the reviewer objects, the developer gets the findings and tries again. After the third failed round the factory stops, and nothing is merged or published.

The main idea: **Claude does the creative work, plain scripts decide what ships.** A script cannot be talked into anything.

## The Claude building blocks

| Piece | Repository and folder | What it is | Why we need it |
| --- | --- | --- | --- |
| CLAUDE.md | Product: `CLAUDE.md` | Project facts that Claude reads in every session | Every role knows the stack, layout and commands |
| Rules | Product: `.claude/rules/` | Standards that load only when Claude opens a matching file | Test standards appear when it works on tests, so CLAUDE.md stays short |
| Settings | Product: `.claude/settings.json` | Permissions for people who work on the product with Claude | You are not asked for every test run |
| Skill for you | Product: `.claude/skills/spec/` | `/spec` turns an idea into a ticket | The ticket is complete before the factory starts |
| Skills | Factory: `.claude/skills/` | Procedures, started with `/name` | What to do: plan, build, fix, review |
| Agents | Factory: `.claude/agents/` | Roles with their own instructions, tools and model | Who does it: planner, developer, reviewer |
| Role permissions | Factory: `roles/` | What each role may do unattended, and which hooks it has | One short file is the whole list |
| Hooks | Factory: `hooks/` | Scripts that Claude Code runs at fixed moments | They always run, even if Claude forgets or disagrees |

The factory has a CLAUDE.md of its own. It is for people who change the factory, and is not used while a feature is built.

CLAUDE.md, rules, skills and agents are **guidance**: Claude normally follows them, but nothing forces it. Hooks and permissions are **enforcement**: Claude Code applies them whatever Claude wants. Anything that must never happen belongs in the second group.

### The three roles

Each role runs as a separate Claude session. They share files, not conversations. The reviewer sees the specification and the code but not the developer's reasoning, so it cannot be persuaded by it.

| Role | Model | Can do |
| --- | --- | --- |
| Planner | Opus | Read |
| Developer | Sonnet | Read, change files in `src/`, run tests and checks |
| Reviewer | Opus | Read |

The reviewer does not approve anything itself. It reports for each criterion whether it is met and where the evidence is. `pipeline/verdict.mjs` approves only if every criterion of the specification is met and nothing blocks.

### The three hooks

They belong to the developer. The planner and the reviewer cannot change anything.

| Moment | Script | Effect |
| --- | --- | --- |
| Before an edit | `no-shortcuts.mjs` | Refuses edits that skip a test or disable a type or lint check |
| After an edit | `format.mjs` | Formats the file |
| When Claude wants to finish | `verify-before-stop.mjs` | Runs all checks and sends the developer back if they fail, three times at most |

### Why there is no MCP server

MCP servers connect Claude to other systems, such as a CRM or Jira. The factory needs only the code, and the scripts handle GitHub. Without them there is less to set up, less that can fail, and nothing that could leak data. A natural next step after the prototype would be to read tickets from Jira.

## Permissions

### How a decision is made

Before Claude uses a tool, Claude Code checks the rules in this order:

1. **deny**: refused, always
2. **ask**: a person must confirm
3. **allow**: runs without asking
4. **no rule matches**: the permission mode decides

The first match wins, so an allow rule can never lift a deny rule. A rule names a tool and optionally what it applies to:

- `Edit(src/**)`: change files under `src/`
- `Bash(npm run verify)`: exactly this command
- `Bash(npm run test -- *)`: this command with any arguments

### You at your computer, and the factory

| | You, working locally | The factory |
| --- | --- | --- |
| Nobody has a rule for it | Current versions start in auto mode: a second model checks the action. In manual mode you are asked | Refused, because nobody can answer |
| `ask` rules | You are asked | Refused |
| Rules come from | The product's `.claude/settings.json`, once you trust the folder, plus your own settings | The factory's `roles/`, plus the `deny` and `ask` rules in the product's `.claude/settings.json` |
| Can change | Everything | Only `src/` of the product |

Press Shift+Tab in Claude Code to switch the mode. `/permissions` shows all active rules.

In the log of a factory run you will see "Ignoring 6 permissions.allow entries". That is intended: Claude Code ignores the allow rules of a repository nobody has trusted on that machine, so the factory passes its own list.

We do not use `--dangerously-skip-permissions`. It is the quick way to run unattended, but it also switches off the list above.

### The second wall

Permission rules look at the text of a command, so they are not a perfect barrier. The workflow is built so that a mistake inside Claude's session does little harm:

- The job that runs Claude has a **read-only GitHub token**. It cannot push, merge or publish.
- The Claude token is hidden from every command and test that Claude starts.
- Claude hands over a patch file. A script refuses it if it touches anything outside `src/`, deletes a test or disables a check.
- The job that merges never runs Claude or the new code.
- Each job runs on a new machine that is deleted afterwards.

Anyone can open an issue in a public repository, but only the owner can start a run, and only for the owner's own issues. Comments are ignored.

## Setting it up

Both repositories are public and belong to the same account. These settings are made in **MOMENTUM** on GitHub:

1. **Settings > Secrets and variables > Actions**: add `CLAUDE_CODE_OAUTH_TOKEN` with the output of `claude setup-token`.
2. **Settings > Actions > General > Workflow permissions**: tick "Allow GitHub Actions to create and approve pull requests" and save.
3. **Settings > Pages > Source**: choose "GitHub Actions".
4. **Issues > Labels**: create the label `factory:go`.

**SmartFORGE** needs one setting, for its control screen: **Settings > Pages > Source** set to "GitHub Actions". It needs no secret.

The factory expects the product to provide:

- `package.json` with the scripts `format`, `lint`, `typecheck`, `test` (`vitest run`), `build` (into `dist/`) and `verify`, which runs all checks and the build
- a `package-lock.json`, and Prettier as a development dependency
- the relative base path `base: "./"` in the Vite configuration, because the site lives in a subfolder

## Using it

**Write a feature:** run `claude` in the product repository and type `/spec` followed by your idea. Claude asks its questions and creates the issue. You add the label when you agree.

**Prepare the demo:** when the app is at its starting point, mark it once:

```bash
git tag demo-start
git push origin demo-start
```

**Repeat the demo:** run the workflow "Reset demo" under Actions in the product repository. It restores `src/` and publishes the old version. Then add `factory:go` to the same issue again.

**During the demo:** open the control screen at https://geziefer.github.io/SmartFORGE/. For the details, open the running workflow in the Actions tab of the product repository. The rounds are visible as separate steps, and the log shows what Claude is doing. GitHub Pages can serve the previous version from the browser cache for a few minutes, so reload with Cmd+Shift+R.

## Limits of the prototype

- One feature at a time. A second one waits, and a third replaces the waiting one.
- MOMENTUM always uses the newest version of SmartFORGE, so do not change it shortly before the demo.
- Features can change only `src/`: no new dependencies, no backend.
- If `main` changes during a run, the factory stops instead of merging something it has not tested.
- Runs use the limits of the Claude subscription behind the token.
- There is no approval step before publishing. That is the point of the demo, but a real product would need one, plus a test environment.
