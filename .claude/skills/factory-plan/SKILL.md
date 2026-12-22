---
name: factory-plan
description: Factory step 1. Write the implementation plan for the specification in .factory/spec.md.
disable-model-invocation: true
---

Write the implementation plan for the specification in `.factory/spec.md`.

1. Read the specification, then the code it touches, including the existing tests.
2. Choose the smallest design that satisfies every acceptance criterion and fits the current structure.
3. Reply with the plan only. Your reply is saved and handed to the developer, who has not seen your research.

Use this structure and stay under 60 lines:

```markdown
## Approach
Two or three sentences.

## Changes
- `src/path/file.ts`: what changes and why

## Tests
- AC1: test file, starting state, action and expected result

## Assumptions
- What the specification left open and how you settled it
```

List only files under `src/`. Every acceptance criterion needs at least one test.
