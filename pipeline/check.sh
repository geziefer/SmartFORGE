#!/usr/bin/env bash
# Saves the change as .factory/change.patch and checks it. A failed check does
# not fail the step: it writes .factory/feedback.md for the next repair round.
set -euo pipefail
pipeline=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)

rm -f .factory/feedback.md
echo '.factory/' >>.git/info/exclude
git add --all
git diff --cached --binary --no-renames HEAD >.factory/change.patch

checks=passed
if ! node "$pipeline/check-patch.mjs" .factory/change.patch | tee .factory/check.log; then
  checks=failed
elif ! env -u GITHUB_ENV -u GITHUB_OUTPUT -u GITHUB_PATH -u GITHUB_STATE -u GITHUB_STEP_SUMMARY \
  npm run verify 2>&1 | tee .factory/check.log; then
  checks=failed
fi

if [[ $checks == failed ]]; then
  {
    echo "The automatic checks failed:"
    echo
    echo '```text'
    tail -n 100 .factory/check.log
    echo '```'
  } >.factory/feedback.md
fi
echo "CHECKS=$checks" >>"${GITHUB_ENV:-/dev/null}"
echo "Checks $checks"
