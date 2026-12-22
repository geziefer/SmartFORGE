---
name: factory-fix
description: Factory repair step. Resolve the findings in .factory/feedback.md.
disable-model-invocation: true
---

Your change was rejected. Resolve every finding in `.factory/feedback.md`.

1. Read `.factory/feedback.md`, `.factory/spec.md` and `.factory/change.patch`, which holds the change so far.
2. Find the cause of each finding before you edit. Fix the cause in the code. Change a test only when the test itself contradicts the specification.
3. Leave everything that was not criticised as it is.

`npm run verify` runs automatically when you finish. If it fails, you get the output and continue.

End with one line per finding: what was wrong and what you changed.
