// Reads the acceptance criteria from a specification.
export function criteriaIds(spec) {
  const section = spec.split(/^#+\s*Acceptance criteria\s*$/im)[1]?.split(/^#+\s/m)[0] ?? "";
  return [...section.matchAll(/^\s*(?:[-*]\s+)?(?:\[[ x]\]\s*)?\**(AC\d+)\**\s*:/gim)].map(
    ([, id]) => id.toUpperCase(),
  );
}
