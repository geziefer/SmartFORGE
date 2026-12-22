// Ways to make checks pass without fixing the code. Used by the hook that
// stops them while Claude edits, and by check-patch.mjs before a change ships.
const shortcuts = [
  [/\b(?:it|test|describe)\.(?:skip|only|todo|skipIf|runIf)\b/, "a skipped or exclusive test"],
  [/@ts-(?:ignore|nocheck|expect-error)/, "a disabled type check"],
  [/eslint-disable/, "a disabled lint rule"],
  [/prettier-ignore/, "disabled formatting"],
];

export function findShortcuts(text) {
  return shortcuts.filter(([pattern]) => pattern.test(text)).map(([, name]) => name);
}
