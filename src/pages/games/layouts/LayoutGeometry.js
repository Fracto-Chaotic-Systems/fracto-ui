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

// The rings whose lone axis pedestal stands in the west aisle, which widens round it.
export const aisle_islands = (layout) =>
  layout.plan.west_aisle
    ? layout.rings.filter(
        (ring) =>
          ring.radius < layout.plan.west_aisle &&
          ring.emblems.some(stands_on_axis),
      )
    : [];

// The risers each aisle climbs: all of them on the east, and on the west those inside
// the end of the west aisle.
export const aisle_steps = (layout) => [
  ...layout.rings.map((ring) => ({ ring, side: 1 })),
  ...layout.rings
    .filter((ring) => ring.riser <= (layout.plan.west_aisle ?? -1))
    .map((ring) => ({ ring, side: -1 })),
];

// SVG path of the arc at `radius` from angle `from` round to `to` (to > from).
export function plan_arc(layout, radius, from, to) {
  const start = plan_point(layout, radius, from);
  const end = plan_point(layout, radius, to);
  const large = to - from > 180 ? 1 : 0;
  return `M${start.x},${start.y} A${radius},${radius} 0 ${large} 0 ${end.x},${end.y}`;
}

// Outer edge of a ring's tier: the riser of the next ring, or the wall.
export const tier_outer_radius = (layout, index) =>
  layout.rings[index + 1]?.riser ?? layout.plan.wall;

// Where a docent stepping off a pedestal towards the centre arrives: the ring's walking
// path, or (innermost ring) the edge of its tier above the centre floor.
export const step_off_radius = (ring) => ring.walkway?.radius ?? ring.riser;

export const is_reflection = (emblem) => emblem.label.endsWith("'");

export const emblem_shape = (emblem) =>
  emblem.kind === "node"
    ? "circle"
    : emblem.kind === "freeform"
      ? "diamond"
      : "square";

export const layout_room_count = (layout) => layout.rooms;
