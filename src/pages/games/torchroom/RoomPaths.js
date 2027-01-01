/**
 * The ways over the carpet of a torch room, as a net: stops, and the middle of the carpet between them. From the disk in the
 * centre a way goes to each side of the basin, one on to the door, and by the west aisle one up to the walking path
 * of every tier, which ends on both sides of the way to the door. Pure numbers, from the layout (`WorldLayouts.js`).
 */
import { torch_room_floor } from "@fracto/sdk/game/TorchRoomShell.js";
import { WALK, footing } from "./RoomWalk.js";

const { PI, asin, cos, hypot, max, round, sin } = Math;
const APART = 1.5; // metres from one stop to the next, about
const FROM_EDGE = 0.45; // of the basin to the last stop on it
const FINE = 0.08; // metres between the points of a way
const ROUND = { aside: 0.29, ahead: 0.75 }; // metres by which one goes round a pedestal, and from where

const unit = ([x, z]) => {
  const far = hypot(x, z) || 1;
  return [x / far, z / far];
};
const way_between = (a, b) => unit([b[0] - a[0], b[1] - a[1]]);

/**
 * { stops, ways, basin }: `basin`: metres from the centre in which all is carpet; `stops`: Map of id to { id, at: [x, z], y, crossing }, `crossing` where the aisle meets the
 * path of a tier; `ways`: Map of id to what leads away from there,
 * [{ to, points, long, round, out, in }], `points` from there to the other stop, `round` the pedestal that it goes round, or null, `out` and `in` the directions in which it leaves
 * and arrives.
 */
export function room_paths(layout, pedestals = []) {
  const { plan, rings } = layout,
    m = (units) => units * plan.metres_per_unit,
    stops = new Map(),
    ways = new Map(),
    in_the_way = pedestals.filter(({ x, z }) => footing(layout, x, z));
  const stop = (id, x, z) => {
    stops.set(id, { id, at: [x, z], y: torch_room_floor(layout, x, z).y });
    ways.set(id, []);
    return id;
  };
  const join = (a, b, points, round_what = null) => {
    const long = points
      .slice(1)
      .reduce(
        (sum, p, i) => sum + hypot(p[0] - points[i][0], p[1] - points[i][1]),
        0,
      );
    for (const [from, to, line] of [
      [a, b, points],
      [b, a, [...points].reverse()],
    ]) {
      const some = Math.min(3, line.length - 1);
      ways.get(from).push({
        to,
        points: line,
        long,
        round: round_what,
        out: way_between(line[0], line[some]),
        in: way_between(line.at(-1 - some), line.at(-1)),
      });
    }
  };
  /** Straight along the axis of the aisles, round the pedestals that stand there. */
  const straight = (a, b, ids) => {
    const parts = max(1, round(hypot(b[0] - a[0], b[1] - a[1]) / APART));
    const at = (t) => {
      const x = a[0] + (b[0] - a[0]) * t,
        z = a[1] + (b[1] - a[1]) * t;
      if (a[1] || b[1]) return [x, z];
      const aside = in_the_way.reduce((most, one) => {
        const near = 1 - Math.abs(x - one.x) / ROUND.ahead;
        return near > 0
          ? max(most, ROUND.aside * near * near * (3 - 2 * near))
          : most;
      }, 0);
      return [x, z + aside];
    };
    let before = ids.from;
    for (let i = 1; i <= parts; i++) {
      const [t0, t1] = [(i - 1) / parts, i / parts],
        many = max(
          3,
          Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / parts / FINE),
        ),
        points = Array.from({ length: many + 1 }, (_, k) =>
          at(t0 + ((t1 - t0) * k) / many),
        ),
        here =
          i === parts && stops.has(ids.to)
            ? ids.to
            : stop(
                i === parts ? ids.to : `${ids.to}<${parts - i}`,
                ...points.at(-1),
              );
      const [x0, x1] = [points[0][0], points.at(-1)[0]].sort((p, q) => p - q),
        one = !a[1] && !b[1] && in_the_way.find(({ x }) => x > x0 && x < x1);
      join(before, here, points, one ? [one.x, one.z] : null);
      before = here;
    }
  };
  /** Round the centre from one angle to another, over stops at both ends. */
  const arc = (radius, from, to, parts, name) => {
    const on = (angle) => [radius * cos(angle), -radius * sin(angle)];
    for (let i = 1; i <= parts; i++) {
      const [a, b] = [i - 1, i].map((k) => from + ((to - from) * k) / parts),
        many = max(3, Math.ceil((radius * Math.abs(b - a)) / FINE)),
        points = Array.from({ length: many + 1 }, (_, k) =>
          on(a + ((b - a) * k) / many),
        ),
        id = name(i);
      if (!stops.has(id)) stop(id, ...on(b));
      join(name(i - 1), id, points);
    }
  };

  const basin = m(plan.floor) - FROM_EDGE;
  stop("centre", 0, 0);
  for (const [to, end] of [
    ["east", [basin, 0]],
    ["north", [0, -basin]],
    ["west", [-basin, 0]],
    ["south", [0, basin]],
  ])
    straight([0, 0], end, { from: "centre", to });
  straight([basin, 0], [m(plan.wall) - WALK.door - 0.02, 0], {
    from: "east",
    to: "door",
  });
  let below = { id: "west", x: -basin };
  rings.slice(1).forEach(({ number, walkway }) => {
    const radius = m(walkway.radius),
      id = `tier ${number}`;
    straight([below.x, 0], [-radius, 0], { from: below.id, to: id });
    stops.get(id).crossing = true;
    below = { id, x: -radius };
    // beside the way to the door the carpet ends
    const end = asin((m(plan.aisle) / 2 + 2.5 * WALK.edge) / radius),
      parts = max(1, round((radius * (PI - end)) / APART));
    for (const [side, to] of [
      ["left", 2 * PI - end],
      ["right", end],
    ])
      arc(radius, PI, to, parts, (i) => (i ? `${id} ${side} ${i}` : id));
  });
  return { stops, ways, basin: m(plan.floor) - WALK.edge };
}
