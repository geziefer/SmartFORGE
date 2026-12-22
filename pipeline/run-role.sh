#!/usr/bin/env bash
# Runs one unattended Claude session in the product repository, which must be the
# current directory: run-role.sh <agent> <skill> [json-schema]
#
#   agent   who works: .claude/agents/<agent>.md sets role, tools and model
#   skill   what to do: .claude/skills/<skill>/SKILL.md
#
# The agents and skills are loaded from this repository through --add-dir.
# Permissions and hooks come from roles/. In a --print run nobody can answer
# a prompt, so everything that would need approval and is not allowed is refused.
# The final result is written to .factory/<skill>.json.
set -euo pipefail

agent=$1
skill=$2
schema=${3:-}
FACTORY_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
export FACTORY_DIR

case "$agent" in
  factory-developer) role=$FACTORY_DIR/roles/developer.json ;;
  *) role=$FACTORY_DIR/roles/read-only.json ;;
esac

args=(
  --print "/$skill"
  --agent "$agent"
  --setting-sources project
  --add-dir "$FACTORY_DIR"
  --settings "$role"
  --permission-mode default
  --strict-mcp-config
  --max-turns "${FACTORY_MAX_TURNS:-80}"
  --output-format stream-json --verbose
)
if [[ -n "$schema" ]]; then
  args+=(--json-schema "$(cat "$schema")")
fi

# Hides the Claude token from every command and test that Claude starts.
# Needs bubblewrap, and always uses permission mode default.
export CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1
export CLAUDE_CODE_DISABLE_AUTO_MEMORY=1
export CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1
export DISABLE_AUTOUPDATER=1

# Code written by Claude runs inside this session, so it must not reach the
# files through which a step controls the rest of the workflow.
env -u GITHUB_ENV -u GITHUB_OUTPUT -u GITHUB_PATH -u GITHUB_STATE -u GITHUB_STEP_SUMMARY \
  claude "${args[@]}" </dev/null |
  node "$FACTORY_DIR/pipeline/stream-log.mjs" ".factory/$skill.json"
