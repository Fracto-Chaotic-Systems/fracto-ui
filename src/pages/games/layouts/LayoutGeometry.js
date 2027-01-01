// Plan-view geometry for a torch room. Pure numbers, no rendering.
//
// Sizes are not decided here: each world's ring radii, risers, walking paths, wall and
// doorway come with the layout (`@fracto/sdk/game/WorldLayouts.js`), where they are worked
// out from what that world's emblems need. This module only places things on the page.
// Angles are degrees: 0 is the door at the east, positive is the positive-i side (up).

const radians = (degrees) => (degrees * Math.PI) / 180;

// The square page a layout is drawn on, and its centre.
export const layout_view = (layout) => ({
  size: 2 * layout.plan.extent,
  center: layout.plan.extent,
});

// Page position of the point at `radius` and `angle` from the centre of the room.
export function plan_point(layout, radius, angle) {
  const { center } = layout_view(layout);
  return {
    x: center + radius * Math.cos(radians(angle)),
    y: center - radius * Math.sin(radians(angle)),
  };
}

// Page position of an emblem: on its ring, at its angle.
export const emblem_position = (layout, ring, emblem) =>
  plan_point(layout, ring.radius, emblem.angle);

// An inline emblem that stands alone, on the axis at the west end.
export const stands_on_axis = (emblem) => Math.abs(emblem.angle) === 180;

// SVG path of the arc at `radius` from angle `from` round to `to` (to > from).
export function plan_arc(layout, radius, from, to) {
  const start = plan_point(layout, radius, from);
  const end = plan_point(layout, radius, to);
  const large = to - from > 180 ? 1 : 0;
  return `M${start.x},${start.y} A${radius},${radius} 0 ${large} 0 ${end.x},${end.y}`;
}

// The way to the door is level with the centre floor: cut through the tiers from the first riser to
// the wall. Its two sides as lines [from, to] on the page; none in a room with one ring.
export function passage_sides(layout) {
  const { passage, wall } = layout.plan;
  if (!passage) return [];
  return [1, -1].map((side) =>
    [passage.from, wall].map((radius) =>
      plan_point(
        layout,
        radius,
        (side * Math.asin(passage.half_width / radius) * 180) / Math.PI,
      ),
    ),
  );
}

// Half the angle that this way takes out of a circle, in degrees.
export const passage_angle = (layout, radius) =>
  (Math.asin((layout.plan.passage?.half_width ?? 0) / radius) * 180) / Math.PI;

// Where the walking path of a tier more than one step above that way comes down to it by stairs, cut into the tier: on
// both sides the edges of the treads as lines [from, to] on the page, and the side of the tier beside them as
// an arc ({ radius, from, to } in degrees).
export function path_stairs(layout) {
  const { passage, stair_tread_m, metres_per_unit } = layout.plan;
  if (!passage) return [];
  return layout.rings.slice(2).flatMap(({ number, tier, riser, walkway }) => {
    const outer = walkway.radius + walkway.width / 2;
    const edge = (step) =>
      passage.half_width + (step * stair_tread_m) / metres_per_unit;
    const angle = (radius, off) => (Math.asin(off / radius) * 180) / Math.PI;
    return [1, -1].map((side) => {
      const lines = Array.from({ length: tier - 2 }, (_, i) =>
        [riser, outer].map((radius) =>
          plan_point(layout, radius, side * angle(radius, edge(i + 1))),
        ),
      );
      const ends = [angle(outer, edge(0)), angle(outer, edge(tier - 2))].map(
        (degrees) => side * degrees,
      );
      const [from, to] = ends.sort((a, b) => a - b);
      return { number, side, lines, arc: { radius: outer, from, to } };
    });
  });
}

// Outer edge of a ring's tier: the riser of the next ring, or the wall.
export const tier_outer_radius = (layout, index) =>
  layout.rings[index + 1]?.riser ?? layout.plan.wall;

// Where a docent stepping off a pedestal towards the centre arrives: the ring's walking
// path, or (innermost ring) the edge of the carpet round the transport disk.
export const step_off_radius = (layout, ring) =>
  ring.walkway?.radius ?? layout.plan.floor;

// The square window that frames one ring alone: [left, top, size].
export function ring_window(layout, ring) {
  const { center } = layout_view(layout);
  const reach = ring.radius + layout.plan.personal;
  return [center - reach, center - reach, 2 * reach];
}

// A plan length in metres, at the layout's working scale.
export const plan_metres = (layout, units) =>
  units * layout.plan.metres_per_unit;

export const is_reflection = (emblem) => emblem.label.endsWith("b");

export const emblem_shape = (emblem) =>
  emblem.kind === "node"
    ? "circle"
    : emblem.kind === "freeform"
      ? "diamond"
      : "square";

export const layout_room_count = (layout) => layout.rooms;
