/**
 * The shortest way over the net of `RoomPaths.js`, from anywhere on the carpet to anywhere on it. The basin is open: there one goes
 * straight. Pure numbers.
 */
const { hypot, max, min } = Math;
const AT_STOP = 0.12; // metres: so near, one is there

const far_of = (a, b) => hypot(b[0] - a[0], b[1] - a[1]);
const long_of = (points) =>
  points.slice(1).reduce((sum, p, i) => sum + far_of(points[i], p), 0);
export const way_between = (a, b) => {
  const far = far_of(a, b) || 1;
  return [(b[0] - a[0]) / far, (b[1] - a[1]) / far];
};
/** How a line comes to its end. */
const end_way = (points) =>
  way_between(points.at(-1 - min(3, points.length - 1)), points.at(-1));

/** `basin`: metres from the centre in which one goes straight. */
export function create_room_routes({ stops, ways, basin }) {
  const in_basin = (at) => hypot(...at) <= basin,
    open = [...stops.values()].filter(({ at }) => in_basin(at));
  const stop_at = (at) =>
    [...stops.values()].find((one) => far_of(one.at, at) < AT_STOP)?.id ?? null;

  /** The piece of a way that is nearest: { from, way, i }, i the point after which one is. */
  function nearest(at) {
    let best = null,
      least = Infinity;
    for (const [from, list] of ways)
      for (const way of list)
        for (let i = 0; i < way.points.length - 1; i++) {
          const [a, b] = [way.points[i], way.points[i + 1]],
            long = far_of(a, b) || 1,
            [dx, dz] = way_between(a, b),
            t = max(0, min(long, (at[0] - a[0]) * dx + (at[1] - a[1]) * dz)),
            far = far_of(at, [a[0] + dx * t, a[1] + dz * t]);
          if (far < least - 1e-9) {
            least = far;
            best = { from, way, i };
          }
        }
    return best;
  }
  const link = (at, to, points, round = null) => {
    const all = [at, ...points];
    return {
      to,
      points,
      round,
      long: long_of(all),
      out: way_between(
        at,
        points.find((p) => far_of(at, p) > 0.2) ?? points.at(-1),
      ),
      way: end_way(all),
    };
  };
  /** To the stops that come next from any place: [{ to, points, long, out, way, round }], `points` without the place itself. */
  function links(at) {
    const here = stop_at(at);
    if (here) return [link(at, here, [stops.get(here).at])];
    if (in_basin(at)) return open.map((one) => link(at, one.id, [one.at]));
    const { from, way, i } = nearest(at);
    return [
      link(at, way.to, way.points.slice(i + 1), way.round),
      link(at, from, way.points.slice(0, i + 1).reverse(), way.round),
    ];
  }
  /** Without any stop in between: the points, or null. */
  function directly(at, to) {
    if (in_basin(at) && in_basin(to)) return [to];
    if (in_basin(at) || in_basin(to)) return null;
    const a = nearest(at),
      b = nearest(to);
    if (a.way !== b.way) return null;
    const { points } = a.way;
    return a.i <= b.i
      ? [...points.slice(a.i + 1, b.i + 1), to]
      : [...points.slice(b.i + 1, a.i + 1).reverse(), to];
  }

  return {
    stop_at,
    links,
    in_basin,
    /** The legs to a place: [{ id, points, way, round }]; the last one, which ends there, has no `id`. */
    find(at, to) {
      const straight = directly(at, to);
      if (straight)
        return [
          { id: null, points: straight, way: end_way([at, ...straight]) },
        ];
      const best = new Map(
          links(at).map((one) => [one.to, { far: one.long, leg: one }]),
        ),
        ends = new Map(links(to).map((one) => [one.to, one])),
        done = new Set();
      let goal = null;
      while (true) {
        let now = null;
        for (const [id, { far }] of best)
          if (!done.has(id) && (now === null || far < best.get(now).far))
            now = id;
        if (now === null || (goal && best.get(now).far >= goal.far)) break;
        done.add(now);
        const { far } = best.get(now),
          end = ends.get(now);
        if (end && (!goal || far + end.long < goal.far))
          goal = { id: now, far: far + end.long };
        for (const way of ways.get(now))
          if (far + way.long < (best.get(way.to)?.far ?? Infinity))
            best.set(way.to, {
              far: far + way.long,
              before: now,
              leg: {
                points: way.points.slice(1),
                way: way.in,
                round: way.round,
              },
            });
      }
      const last = [...ends.get(goal.id).points].reverse().slice(1),
        legs = [
          {
            id: null,
            points: [...last, to],
            way: end_way([stops.get(goal.id).at, ...last, to]),
          },
        ];
      for (let id = goal.id; id; id = best.get(id).before) {
        const { points, way, round } = best.get(id).leg;
        legs.unshift({ id, points, way, round });
      }
      return legs;
    },
  };
}
