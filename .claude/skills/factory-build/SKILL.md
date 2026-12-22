---
name: factory-build
description: Factory step 2. Implement the plan in .factory/plan.md with tests.
disable-model-invocation: true
---

Implement the specification in `.factory/spec.md` by following the plan in `.factory/plan.md`. If the two disagree, the specification wins.

1. Read both files and the source files the plan names.
2. Write the logic and its tests, then the interface and its tests. Every acceptance criterion needs a test whose name starts with its id.
3. Run single test files while you work.
4. Before you finish, go through the criteria one by one and confirm that the code satisfies each of them, including the "Out of scope" list.

`npm run verify` runs automatically when you finish. If it fails, you get the output and continue.

End with a summary of at most five lines: what changed, and any deviation from the plan.
