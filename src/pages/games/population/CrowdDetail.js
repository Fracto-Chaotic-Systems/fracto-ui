/**
 * How many triangles a room of docents may cost, and who gets them. Pure numbers, no three.js.
 *
 * `share_out` gives the nearest the best detail within a budget; `create_budget` finds a budget
 * that suits the device, as the flight's governor finds its level (meshflight/MeshFlightGovernor.js).
 */

/** Pixels by which a figure may differ from the full one before more detail is worth its cost. */
export const FINE_ENOUGH = 0.25;
/**
 * Triangles for each pixel that a figure covers: about half of them face away, so two leave one
 * for every pixel. More could not be seen, however many the model has.
 */
export const PER_PIXEL = 2;
const STAY = 1.2; // detail that is there already is kept a little longer, or it would flicker
const HOLD = 0.02; // nearer by so much for each level that it has: two side by side do not swap
const COVERS = 0.17; // of the square of its height: what a standing docent covers, from in front

/** Pixels that a figure `height` metres tall covers; `scale`: pixels to a metre, a metre away. */
export const pixels_of = (height, distance, scale) =>
  COVERS * ((height * scale) / Math.max(0.05, distance)) ** 2;

/**
 * How wide a point is smeared by a lens, in pixels, `distance` metres away. `aperture`: how wide
 * the lens is open, in metres (0: all is sharp); `focus`: metres at which it is sharp.
 */
export const blur_of = ({ aperture = 0, focus = 1 }, distance, scale) =>
  (aperture * scale * Math.abs(distance - focus)) /
  (Math.max(0.05, distance) * focus);

/**
 * `people`: [{ id, distance, height, costs, level, blur }], `costs` the triangles of each level
 * (0 = full), `level` the present one, if any, `blur` in pixels (`blur_of`), if any. `errors`:
 * metres by which each level differs from the full one. `scale`: pixels to a metre, one metre
 * away; Infinity: full detail for all.
 *
 * The nearest is served first, up to all that can be seen of it. The others follow by what is
 * wrong with them on the screen, and by how near they are. Whatever the budget, everybody is
 * drawn, at least at the coarsest level, and when it runs short nobody has more detail than
 * somebody nearer. Returns { levels: Map id → level, triangles, limited }; `limited`: more would
 * be of use.
 */
export function share_out(people, budget, errors, scale) {
  const coarsest = errors.length - 1,
    list = people
      .map((one) => ({
        ...one,
        now: coarsest,
        short: false,
        order: one.distance * (1 - HOLD * (coarsest - (one.level ?? coarsest))),
      }))
      .sort((a, b) => a.order - b.order);
  let triangles = list.reduce((sum, { costs }) => sum + costs[coarsest], 0),
    limited = triangles > budget;
  /** What is wrong with it, in pixels, or 0 if nothing that one could see. */
  const wrong = (one) => {
    if (one.now === 0 || one.short) return 0;
    if (scale === Infinity) return 1;
    const slack = (one.level ?? coarsest) < one.now ? STAY : 1,
      off = (errors[one.now] * scale) / Math.max(0.05, one.distance),
      // what is smeared over b pixels needs no detail finer than that
      smear = Math.max(1, one.blur ?? 0),
      most =
        (PER_PIXEL * pixels_of(one.height ?? 1.3, one.distance, scale)) /
        smear ** 2;
    return off * slack > FINE_ENOUGH * smear &&
      one.costs[one.now] < most * slack
      ? off
      : 0;
  };
  for (;;) {
    let next = null,
      worst = 0;
    if (list.length && wrong(list[0])) next = list[0];
    else
      for (const one of list) {
        const by = wrong(one) / one.order;
        if (by > worst) {
          worst = by;
          next = one;
        }
      }
    if (!next) break;
    const more = next.costs[next.now - 1] - next.costs[next.now],
      passed = list
        .slice(0, list.indexOf(next))
        .some(({ now, short }) => short && now >= next.now);
    if (passed || triangles + more > budget) next.short = limited = true;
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

const MOVED = [0.04, 0.15]; // share of the distance, and metres, by which somebody may sway
const MORE = 1.1; // times the budget, before it is worth sharing out again

/**
 * `share_out`, but only when something has changed: somebody has come, gone or moved, the picture has another
 * size, or there are fewer triangles or clearly more. Otherwise those who sway as they breathe would change
 * places in the row, and everybody near the edge between two levels would flicker.
 */
export function create_sharing(errors) {
  let last = null;
  const same = (people, budget, scale) =>
    last !== null &&
    scale === last.scale &&
    people.length === last.people.size &&
    (budget >= last.result.triangles || budget === last.budget) &&
    (budget <= last.budget || budget <= Math.abs(last.budget) * MORE) &&
    people.every(({ id, distance, costs, blur = 0 }) => {
      const was = last.people.get(id);
      return (
        was !== undefined &&
        was.full === costs[0] &&
        Math.abs(blur - was.blur) < 0.5 &&
        Math.abs(distance - was.distance) <=
          Math.max(MOVED[0] * was.distance, MOVED[1])
      );
    });
  return (people, budget, scale) => {
    if (!same(people, budget, scale))
      last = {
        budget,
        scale,
        people: new Map(
          people.map(({ id, distance, costs, blur = 0 }) => [
            id,
            { distance, full: costs[0], blur },
          ]),
        ),
        result: share_out(people, budget, errors, scale),
      };
    return last.result;
  };
}

const NEAREST = 0.05, // metres: what is nearer to the eye is not drawn
  FARTHEST = 2;
/**
 * From where on to draw, `distance` metres from the nearest docent. The farther the better: how finely the
 * picture can tell what lies in front, such as cloth on skin, depends on it (at 19 m: 0.4 mm, or 0.01 mm).
 */
export const near_of = (distance) =>
  Math.min(FARTHEST, Math.max(NEAREST, distance * 0.1));

export const BUDGETS = { least: 150_000, most: 3_000_000 };
const SLOW = 18, // milliseconds a frame, as in the flight
  FAST = 17,
  DOWN = 0.75,
  UP = 1.25,
  QUICK = 1.6, // as long as nothing has been too much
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
    proven = 0, // triangles that it has drawn in time
    failed = false, // whether it has ever been too many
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
      if (fast) {
        before = null;
        proven = Math.max(proven, triangles);
      }
      if (slow >= 2) {
        slow = 0;
        // it has drawn more than this in time: triangles are not to blame
        if (triangles < proven * 0.8) return false;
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
        failed = true;
        proven = Math.min(proven, next);
        recovery = time - raised < 5000 ? Math.min(48, recovery * 2) : 6;
        raised = -Infinity;
        budget.value = next;
        return true;
      }
      if (fast) steps = 0;
      if (!limited || !fast || budget.value >= BUDGETS.most) return false;
      if (budget.value < proven || !failed) {
        // known ground, or no bad experience yet: at once
        fast = 0;
        budget.value = Math.min(
          BUDGETS.most,
          Math.max(proven, failed ? 0 : budget.value * QUICK),
        );
        return true;
      }
      if (fast >= recovery) {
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
