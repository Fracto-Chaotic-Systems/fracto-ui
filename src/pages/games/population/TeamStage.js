/**
 * Where a team stands to be looked at: straight lines of pedestals on the tiers of the torch
 * room's plan (`@fracto/sdk/game/WorldLayouts.js`), with the carpet in front of each. From
 * front to back everything is as planned: the height of a tier, where its step is, how far
 * its pedestals and its carpet are. Only the rings are straightened, and stand closer from
 * side to side. Pure numbers, metres; +z is toward the viewer.
 */
import { WORLD_LAYOUTS } from "@fracto/sdk/game/WorldLayouts.js";

export const SPACING = 0.85; // between neighbours, from side to side
const LONGEST = 6; // in a line, where a single world's team is folded

const metres = (layout, units) => units * layout.plan.metres_per_unit;
/** The measures of one ring, seen from its pedestals toward the middle of the room. */
const measures = (layout, ring) => ({
  radius: metres(layout, ring.radius),
  rise: ring.elevation_m,
  edge: metres(layout, ring.radius - ring.riser),
  carpet: ring.walkway && {
    ahead: metres(layout, ring.radius - ring.walkway.radius),
    width: metres(layout, ring.walkway.width),
  },
});

const OUTER = (() => {
  const layout = WORLD_LAYOUTS.find(({ rings }) => rings.length > 1),
    [inner, outer] = layout.rings.map((ring) => measures(layout, ring));
  return {
    ...outer,
    deep: outer.radius - inner.radius,
  };
})();

/** How a single world's team is folded: one to three lines, about equally long. */
function folded(people) {
  const lines = Math.ceil(
      people.length / (people.length > 14 ? 6 : LONGEST + 1),
    ),
    long = Math.ceil(people.length / Math.max(1, lines));
  return Array.from({ length: lines }, (_, i) =>
    people.slice(i * long, (i + 1) * long),
  );
}

/**
 * Lines from front to back: { people, y, z, edge, carpet: { z, width } }, y and z of the floor
 * under the pedestals, `edge` the z of the tier's step (null for a line on the ground).
 * Several worlds of one torch: a line each, as their rings. One world: folded, if it is
 * large, into lines as far apart as rings are, all on one level as its ring is.
 */
export function team_lines(people) {
  const numbers = [...new Set(people.map(({ place }) => place.number))].sort(
      (a, b) => a - b,
    ),
    layout =
      numbers.length > 1 &&
      WORLD_LAYOUTS.find(({ world }) => world === people[0].world);
  const lines = layout
    ? numbers.map((number) =>
        people.filter(({ place }) => place.number === number),
      )
    : folded(people);
  const rings = lines.map((_, i) => {
    const ring =
      layout && layout.rings.find(({ number }) => number === numbers[i]);
    return ring
      ? measures(layout, ring)
      : { ...OUTER, radius: i * OUTER.deep, rise: 0 };
  });
  return lines.map((line, i) => {
    const { radius, rise, edge } = rings[i],
      z = rings[0].radius - radius,
      // the innermost ring looks onto the round carpet, on its own level: here, a strip of it
      carpet = rings[i].carpet ?? OUTER.carpet;
    return {
      people: line,
      y: rise - rings[0].rise,
      z,
      edge: layout && i ? z + edge : null,
      carpet: { z: z + carpet.ahead, width: carpet.width },
    };
  });
}

/**
 * Everyone's place, in the order of the lines. Each line begins at the right, as the plans of
 * the rooms run from the large emblems in the east to the small ones in the west.
 */
export const team_places = (lines) =>
  lines.flatMap(({ people, y, z }, row) =>
    people.map((person, i) => ({
      person,
      row,
      x:
        ((people.length - 1) / 2 - i) * SPACING +
        // to look between the shoulders of the line in front
        (row && (people.length - lines[row - 1].people.length) % 2 === 0
          ? SPACING / 2
          : 0),
      y,
      z,
    })),
  );

export const team_width = (lines) =>
  (Math.max(1, ...lines.map(({ people }) => people.length)) + 0.5) * SPACING;
