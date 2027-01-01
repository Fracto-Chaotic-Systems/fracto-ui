/**
 * The ways over the carpet of a torch room, as a net: stops, and the middle of the carpet between them. From the disk in the
 * centre a way goes to each side of the basin, one on to the door, and by the west aisle one up to the walking path of every tier. Those run all
 * the way round, and across the way to the door, to which they come down by a step or by stairs. Where a docent stands on the aisle,
 * nobody gets past. Pure numbers, from the layout (`WorldLayouts.js`).
 */
import { torch_room_floor } from "@fracto/sdk/game/TorchRoomShell.js";
import { WALK, footing } from "./RoomWalk.js";

const { PI, cos, hypot, max, round, sin } = Math;
const APART = 1.5; // metres from one stop to the next, about
const FROM_EDGE = 0.45; // of the basin to the last stop on it
const FINE = 0.08; // metres between the points of a way

const unit = ([x, z]) => {
  const far = hypot(x, z) || 1;
  return [x / far, z / far];
};
const way_between = (a, b) => unit([b[0] - a[0], b[1] - a[1]]);

/**
 * { stops, ways, basin }: `basin`: metres from the centre in which all is carpet; `stops`: Map of id to
 * { id, at: [x, z], y, crossing }, `crossing` where the path of a tier meets an aisle that goes on; `ways`: Map of id to what
 * leads away from there, [{ to, points, long, out, in }], `points` from there to the other stop, `out` and `in` the
 * directions in which it leaves and arrives.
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
  const join = (a, b, points) => {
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
        out: way_between(line[0], line[some]),
        in: way_between(line.at(-1 - some), line.at(-1)),
      });
    }
  };
  /** Straight on, over stops if it is long; whether one gets there: not past a docent. */
  const straight = (a, b, ids) => {
    const [low, high] = [a[0], b[0]].sort((p, q) => p - q);
    if (!a[1] && !b[1] && in_the_way.some(({ x }) => x > low && x < high))
      return false;
    const long = hypot(b[0] - a[0], b[1] - a[1]),
      parts = max(1, round(long / APART)),
      many = max(3, Math.ceil(long / parts / FINE)),
      at = (t) => [0, 1].map((k) => a[k] + (b[k] - a[k]) * t);
    let before = ids.from;
    for (let i = 1; i <= parts; i++) {
      const points = Array.from({ length: many + 1 }, (_, k) =>
          at((i - 1 + k / many) / parts),
        ),
        id = i === parts ? ids.to : `${ids.to}<${parts - i}`;
      if (!stops.has(id)) stop(id, ...points.at(-1));
      join(before, id, points);
      before = id;
    }
    return true;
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
  const tiers = rings.slice(1).map(({ number, walkway }) => ({
    radius: m(walkway.radius),
    west: `tier ${number}`,
    gate: `gate ${number}`, // where its path crosses the way to the door
    name: (side, i) => `tier ${number} ${side} ${i}`,
  }));
  let last = { id: "east", x: basin };
  for (const { radius, gate } of tiers) {
    straight([last.x, 0], [radius, 0], { from: last.id, to: gate });
    last = { id: gate, x: radius };
  }
  straight([last.x, 0], [m(plan.wall) - WALK.door - 0.02, 0], {
    from: last.id,
    to: "door",
  });
  last = { id: "west", x: -basin };
  for (const { radius, west, gate, name } of tiers) {
    stop(west, -radius, 0);
    straight([last.x, 0], [-radius, 0], { from: last.id, to: west });
    last = { id: west, x: -radius };
    const parts = max(2, round((radius * PI) / APART));
    for (const [side, to] of [
      ["left", 2 * PI],
      ["right", 0],
    ])
      arc(radius, PI, to, parts, (i) =>
        i === 0 ? west : i === parts ? gate : name(side, i),
      );
  }
  for (const { west, gate } of tiers)
    for (const id of [west, gate])
      stops.get(id).crossing = ways.get(id).length > 2;
  return { stops, ways, basin: m(plan.floor) - WALK.edge };
}
