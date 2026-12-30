// The floors that an office builds together (spec/docs/flight.md, What a build makes): what they are called, and which
// three of them can be picked for a build. What stands inside is the page's (web/public/house/halls.js, by the same ids).

/** Every floor that can be built, and in this order a new office is offered them. A floor that the page cannot show yet
 *  (`made` in web/public/house/halls.js) is not in here: web/test/build.test.mjs watches that. One that is in here stays,
 *  because an office may have built it. */
export const HALLS = [
  { id: 'arcade', name: 'The Arcade' },
  { id: 'canteen', name: 'The Canteen' },
  { id: 'cinema', name: 'The Cinema' },
  { id: 'pool', name: 'The Pool' },
] as const satisfies ReadonlyArray<{ id: string; name: string }>;
/** So many can be picked for each build. */
export const PICKS = 3;

/** The floors to pick from for build n, the same for everybody who looks: those that the office has fewest of, so nothing
 *  comes twice before all are there. The window moves on with the number of the build, so what a team left out makes room
 *  for others and comes back later. */
export function choicesFor(n: number, built: readonly string[]): string[] {
  const times = (id: string): number => built.filter((x) => x === id).length, out: string[] = [];
  for (let k = Math.min(...HALLS.map((h) => times(h.id))); out.length < PICKS; k++) {
    const left = HALLS.filter((h) => times(h.id) === k);
    for (let i = 0; i < left.length && out.length < PICKS; i++) out.push(left[((n - 1) * 2 + i) % left.length].id);
  }
  return out;
}

/** What a floor is called: "The Arcade", and the second one "The Arcade v2". `before`: what the office had built then. */
export function hallName(id: string, before: readonly string[] = []): string {
  const v = before.filter((x) => x === id).length + 1;
  return (HALLS.find((h) => h.id === id)?.name ?? 'A new floor') + (v > 1 ? ` v${v}` : '');
}
