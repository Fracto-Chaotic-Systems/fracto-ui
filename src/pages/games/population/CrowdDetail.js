/**
 * How many triangles a room of docents may cost, and who gets them. Pure numbers, no three.js.
 *
 * `share_out` gives the nearest the best detail within a budget; `create_budget` finds a budget
 * that suits the device, as the flight's governor finds its level (meshflight/MeshFlightGovernor.js).
 */

/** Pixels by which a figure may differ from the full one before more detail is worth its cost. */
export const FINE_ENOUGH = 0.25;
const STAY = 1.2; // detail that is there already is kept a little longer, or it would flicker

/**
 * `people`: [{ id, distance, costs, level }], `costs` the triangles of each level (0 = full) and
 * `level` the present one, if any. `errors`: metres by which each level differs from the full
 * one. `scale`: pixels to a metre, one metre away. Whatever the budget, everybody is drawn, at
 * least at the coarsest level; and nobody has more detail than somebody nearer.
 * Returns { levels: Map id → level, triangles, limited }; `limited`: more would be of use.
 */
export function share_out(people, budget, errors, scale) {
  const coarsest = errors.length - 1,
    list = people
      .map((one) => ({ ...one, now: coarsest, done: false }))
      .sort((a, b) => a.distance - b.distance);
  let triangles = list.reduce((sum, { costs }) => sum + costs[coarsest], 0),
    limited = triangles > budget;
  const off = (one) =>
    ((errors[one.now] * scale) / Math.max(0.05, one.distance)) *
    ((one.level ?? coarsest) < one.now ? STAY : 1);
  for (;;) {
    let next = null,
      worst = FINE_ENOUGH;
    for (const one of list)
      if (!one.done && one.now > 0 && off(one) > worst) {
        worst = off(one);
        next = one;
      }
    if (!next) break;
    const more = next.costs[next.now - 1] - next.costs[next.now];
    const nearer = list.slice(0, list.indexOf(next));
    if (nearer.some(({ now, done }) => done && now >= next.now))
      next.done = true;
    else if (triangles + more > budget) next.done = limited = true;
    else {
      next.now -= 1;
      triangles += more;
    }
  }
  return {
    levels: new Map(list.map(({ id, now }) => [id, now])),
    triangles,
    limited,
  };
}

export const BUDGETS = { least: 150_000, most: 3_000_000 };
const SLOW = 18, // milliseconds a frame, as in the flight
  FAST = 17,
  DOWN = 0.75,
  UP = 1.25,
  USELESS = 4; // steps down without gain, after which triangles are not what is slow

/** Where to begin on a device: a guess, which the frames then correct. */
export function first_budget({ touch, cores = 8, memory = 8 } = {}) {
  if (touch) return 300_000;
  return cores <= 4 || memory <= 4 ? 500_000 : 1_000_000;
}

/** A budget that follows the frames. */
export function create_budget(start) {
  let last = null,
    elapsed = 0,
    frames = 0,
    slow = 0,
    fast = 0,
    recovery = 6,
    raised = -Infinity,
    before = null, // { mean, value } when the steps down began
    steps = 0,
    rest = 0, // windows to leave it alone
    patience = 48;
  const budget = {
    value: start,
    reset() {
      last = null;
      elapsed = frames = slow = fast = 0;
    },
    /**
     * One frame drawn at `time` (ms), with so many triangles; `limited`: more would be of use.
     * True when the budget has changed.
     */
    frame(time, triangles, limited) {
      const delta = time - last;
      if (last === null || delta <= 0 || delta >= 1000) {
        budget.reset();
        last = time;
        return false;
      }
      last = time;
      elapsed += delta;
      frames += 1;
      if (elapsed < 500) return false;
      const mean = elapsed / frames;
      elapsed = frames = 0;
      if (rest > 0) {
        rest -= 1;
        return false;
      }
      slow = mean > SLOW ? slow + 1 : 0;
      fast = mean <= FAST ? fast + 1 : 0;
      if (fast) before = null;
      if (slow >= 2) {
        slow = 0;
        before ??= { mean, value: budget.value };
        if (steps >= USELESS && mean > before.mean * 0.92) {
          // something else is slow: better a slow picture in full than a slow one in rough
          budget.value = before.value;
          before = null;
          steps = 0;
          rest = patience; // and longer each time, so that nobody sees it tried again and again
          patience *= 2;
          return true;
        }
        if (mean <= before.mean * 0.92) steps = 0;
        const next = Math.max(
          BUDGETS.least,
          Math.min(budget.value, triangles) * DOWN,
        );
        steps += 1;
        if (next >= budget.value) {
          if (mean > before.mean * 0.92) steps = USELESS;
          return false;
        }
        recovery = time - raised < 5000 ? Math.min(48, recovery * 2) : 6;
        raised = -Infinity;
        budget.value = next;
        return true;
      }
      if (fast) steps = 0;
      if (limited && fast >= recovery && budget.value < BUDGETS.most) {
        fast = 0;
        raised = time;
        budget.value = Math.min(BUDGETS.most, budget.value * UP);
        return true;
      }
      return false;
    },
  };
  return budget;
}
