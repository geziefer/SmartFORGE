---
name: factory-review
description: Factory step 3. Judge the change in .factory/change.patch against .factory/spec.md.
disable-model-invocation: true
---

Judge the change in `.factory/change.patch` against the specification in `.factory/spec.md`.

1. Read the specification first and decide for yourself what each criterion requires.
2. Read the change, then the changed files in full, and the code that uses them.
3. For every acceptance criterion, find the code that fulfils it and the test that proves it. Ask whether the test would fail if the behaviour were broken. If not, the criterion is not met.
4. Look for behaviour that the specification does not ask for or lists as out of scope, for damage to existing features, and for real companies or people in the sample data.

Return every criterion with its id. Set `met` to true only with evidence as `file:line`.

`blocking_issues` holds only defects that a user would notice or that break the specification, each with the file and what must change. Style preferences and ideas go into `notes` and do not block.
