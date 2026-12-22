# SmartFORGE

An automated software factory: reusable GitHub Actions workflows and Claude roles that build features in the product repository `geziefer/MOMENTUM`. How it works: `docs/how-the-factory-works.md`.

## Layout

- `.github/workflows/`: `factory.yml` (issue to live feature) and `deploy.yml`, both called by the product
- `.claude/agents/` and `.claude/skills/`: the roles and their procedures
- `roles/`: permissions and hooks of each role
- `hooks/`: scripts that Claude Code runs during a developer session
- `pipeline/`: scripts that run the roles and decide what ships
- `ui/`: the control screen, a static page published by `.github/workflows/ui.yml`, see `ui/README.md`

## Rules

- A check that decides whether code ships is a script, never an instruction to Claude.
- The job that runs Claude has a read-only GitHub token. Do not give it write permissions.
- Never put `${{ ... }}` containing issue text inside a `run:` script. Pass it through `env:`.
- Scripts run with the product as the current directory. Find factory files relative to the script.
- MOMENTUM calls `main`, so every push here takes effect in the next run.
- The control screen reads job and step names. When you rename one, update `docs/run-status.md` and the control screen in the same commit.
