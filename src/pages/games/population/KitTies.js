/**
 * The two ends of the sash that hang from its knot. The skirt carries them; here each gets a few
 * joints of its own and moves by itself: it is held at the knot, swings back by its weight,
 * is slowed by the air, and lies on the skirt but does not go into it. When the body comes down
 * the cloth would stay where it is: it lags behind, and so seems to rise, slowly, as it is
 * stiff. It hangs as it always did when nothing moves. Lengths in metres, z up, all in the character's own space.
 */
import { inverse, multiply, rotate, swing } from "./KitMovement.js";
import { smooth } from "./KitMath.js";
import { pieces } from "./KitSash.js";

const { hypot, max, min, sin } = Math;

const JOINTS = 6; // of each end
const HELD = 0.012; // so much of it is under the knot and stays there
const STEP = 1 / 120; // seconds
const LONGEST = 0.25; // after a longer gap it hangs still again
const LEAP = 0.12; // and when the knot is suddenly elsewhere, by so much
const WEIGHT = 9.81;
const STOOP = 0.5; // m/s: slower than that is no fall
const LAG = 0.2; // on the way down it falls by so much less than the body, and lags behind
// so much of the way of the body it goes along with, being stiff: to the sides, and up
const ALONG = { flat: 0.75, up: 0.8 };
const AIR = 3.6; // how fast the air brings it to rest, 1/s
// in a walk or a run the skirt swings all the time, and would throw them ever higher: there they cling
// to it, and only trail behind, the tip by so many seconds
const TRAILS = 0.11;
const CLOTH = 3.2; // and how fast it comes to rest on the skirt that carries it
const FLUTTER = { across: 3, off: 5, beat: 7 }; // m/s² at 1 m/s of falling; radians a second
const FASTEST = 1.6; // m/s, of falling, beyond which the air does no more
const PHASES = [0, 2.1];
// how far it bends, in radians: at the knot, there with the air of a fall under it, and from
// one joint to the next
const BENDS = { knot: 0.65, falling: 1, on: 0.22 };

const plus = (a, b, t = 1) => a.map((x, k) => x + b[k] * t);
const minus = (a, b) => a.map((x, k) => x - b[k]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const long = (v) => hypot(v[0], v[1], v[2]);
const unit = (v) => {
  const l = long(v) || 1e-9;
  return v.map((x) => x / l);
};

const known = new WeakMap();
/** The vertices of each hanging end, longest first. */
function ends_of(kit) {
  const { sash } = kit.parts;
  if (!sash?.weights) return [];
  if (!known.has(kit)) {
    const high = (i) => sash.position[i * 3 + 2],
      [, ...rest] = pieces(sash);
    known.set(
      kit,
      rest
        .map((list) => {
          const z = list.map(high);
          return { list, long: Math.max(...z) - Math.min(...z) };
        })
        .filter((end) => end.list.length > 50 && end.long > 0.1)
        .sort((a, b) => b.long - a.long)
        .map(({ list }) => list),
    );
  }
  return known.get(kit);
}

/** The ends of one docent's sash at rest, with `first` as the number of their first joint. */
export function hang_ties(kit, position, first) {
  const { sash } = kit.parts;
  return ends_of(kit).map((list, which) => {
    const at = (i) => Array.from(position.subarray(i * 3, i * 3 + 3)),
      heights = list.map((i) => position[i * 3 + 2]),
      low = Math.min(...heights),
      high = Math.max(...heights) - HELD,
      each = (high - low) / JOINTS;
    const line = [],
      holds = [];
    for (let k = 0; k <= JOINTS; k++) {
      const z = high - k * each,
        sum = [0, 0, 0],
        hold = new Map();
      let all = 0;
      for (const i of list) {
        const w = max(0, 1 - Math.abs(position[i * 3 + 2] - z) / each);
        if (!w) continue;
        all += w;
        at(i).forEach((x, c) => (sum[c] += x * w));
        for (let c = 0; c < 4; c++) {
          const share = sash.weights[i * 4 + c] * w;
          if (share)
            hold.set(
              sash.joints[i * 4 + c],
              (hold.get(sash.joints[i * 4 + c]) ?? 0) + share,
            );
        }
      }
      line.push([sum[0] / all, sum[1] / all, z]);
      // the few joints that carry most of it
      const most = [...hold].sort((a, b) => b[1] - a[1]).slice(0, 4),
        whole = most.reduce((sum, [, w]) => sum + w, 0);
      holds.push(most.map(([j, w]) => [j, w / whole]));
    }
    return { list, line, holds, first: first + which * JOINTS, high, each };
  });
}

/** Gives the vertices of the ends to their own joints. Changes the `sash` as it is drawn. */
export function hold_ties(ties, { source, count, joints, weights }, position) {
  const of = new Map(
    ties.flatMap((tie) => tie.list.map((vertex) => [vertex, tie])),
  );
  for (let i = 0; i < count; i++) {
    const tie = of.get(source[i]);
    if (!tie) continue;
    // a joint has most say in the middle of its stretch
    const down = (tie.high - position[source[i] * 3 + 2]) / tie.each - 0.5,
      a = min(JOINTS - 1, max(0, Math.floor(down))),
      b = min(JOINTS - 1, a + 1),
      by = b === a ? 0 : Math.round(smooth(0, 1, down - a) * 255);
    // above the first stretch it stays with the knot
    if (down < -0.5) continue;
    joints.set([tie.first + a, tie.first + b, 0, 0], i * 4);
    weights.set([255 - by, by, 0, 0], i * 4);
  }
}

/**
 * Moves the ends. `follow(placed, seconds)` takes where the body's joints are and returns, for each
 * joint of the ends, its place `p` and turn `q`.
 */
export function swing_ties(body, ties) {
  const states = ties.map(() => null),
    lengths = ties.map(({ line }) =>
      line.slice(1).map((p, k) => long(minus(p, line[k]))),
    );
  let before = null;

  const back = new Map(); // undoes how a joint is turned at rest
  for (const { holds } of ties)
    for (const [j] of holds.flat()) back.set(j, inverse(body.rest[j]));

  /** Where the skirt would carry it, how that is turned, and which way is off the skirt. */
  const carried = ({ line, holds }, { p }, turned) => {
    const middle = p[body.joint.pelvis];
    return line.map((rest, k) => {
      const place = [0, 0, 0],
        turn = [0, 0, 0, 0];
      for (const [j, w] of holds[k]) {
        const by = turned.get(j),
          to = rotate(by, minus(rest, body.head[j])),
          same = by.reduce((s, x, c) => s + x * turn[c], 0) < 0 ? -w : w;
        for (let c = 0; c < 3; c++) place[c] += (to[c] + p[j][c]) * w;
        for (let c = 0; c < 4; c++) turn[c] += by[c] * same;
      }
      const l = hypot(...turn) || 1;
      return {
        place,
        turn: turn.map((x) => x / l),
        off: unit([place[0] - middle[0], place[1] - middle[1], 0]),
      };
    });
  };

  const at = Array.from({ length: JOINTS + 1 }, () => [0, 0, 0]),
    old = at.map(() => [0, 0, 0]);

  /** One step. It runs many times a frame, so it makes no new lists. */
  const fall = (state, was, now, which, seconds, step, t) => {
    const coming = smooth(0.4, 1.8, -state.rise), // is the body falling, not just stooping?
      along = ALONG.up * (1 - coming),
      falls =
        min(0, max(-WEIGHT, state.lift)) * (1 - LAG * coming) * (1 - along);
    const { x, v, much, gap } = state,
      each = lengths[which],
      // the wind of the fall, not of its own waving, or that would never end
      fast = min(FASTEST, state.wind),
      most = BENDS.knot + (BENDS.falling - BENDS.knot) * min(1, fast),
      // a falling knot leaves it without weight, one that is stopped makes it heavy
      heavy = min(1.5, max(0.45, 1 + state.lift / WEIGHT));
    for (let k = 0; k <= JOINTS; k++)
      for (let c = 0; c < 3; c++) {
        const a = was[k].place[c];
        at[k][c] = a + (now[k].place[c] - a) * t;
        if (k)
          x[k][c] +=
            ((now[0].place[c] - was[0].place[c]) / gap) *
            step *
            (c === 2 ? along : ALONG.flat);
        old[k][c] = x[k][c];
      }
    for (let c = 0; c < 3; c++) x[0][c] = at[0][c];
    let down = 0;
    for (let k = 1; k <= JOINTS; k++) {
      down += each[k - 1];
      const pull = ((WEIGHT * 1.1) / down) * heavy,
        { off } = now[k],
        beat = FLUTTER.beat * seconds - k * 0.95 + PHASES[which % 2],
        loose = (k / JOINTS) * fast,
        across = loose * FLUTTER.across * sin(beat),
        away = loose * FLUTTER.off * (1 + 0.3 * sin(beat * 1.31 + 1));
      for (let c = 0; c < 3; c++) {
        const speed = (now[k].place[c] - was[k].place[c]) / gap,
          side = c === 0 ? -off[1] : c === 1 ? off[0] : 0;
        v[k][c] +=
          step *
          (pull * (at[k][c] - x[k][c]) -
            AIR * v[k][c] * (c === 2 ? 1 : 0.5) -
            CLOTH * (v[k][c] - speed * (c === 2 ? 1 - along : 1 - ALONG.flat)) +
            (c === 2 ? falls : 0) +
            across * side +
            away * off[c]);
        x[k][c] += v[k][c] * step;
      }
    }
    for (let pass = 0; pass < 2; pass++)
      for (let k = 1; k <= JOINTS; k++) {
        // it does not stretch, and is too stiff to fold up
        const a = x[k - 1],
          b = x[k],
          [p, q] = k === 1 ? [at[0], at[1]] : [x[k - 2], a],
          bend = k === 1 ? most : BENDS.on,
          cos = Math.cos(bend),
          sine = sin(bend),
          straight = hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1e-9,
          fx = (q[0] - p[0]) / straight,
          fy = (q[1] - p[1]) / straight,
          fz = (q[2] - p[2]) / straight,
          size = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1e-9;
        let dx = (b[0] - a[0]) / size,
          dy = (b[1] - a[1]) / size,
          dz = (b[2] - a[2]) / size;
        const along = dx * fx + dy * fy + dz * fz;
        if (along < cos) {
          const ax = dx - fx * along,
            ay = dy - fy * along,
            az = dz - fz * along,
            by = sine / (hypot(ax, ay, az) || 1e-9);
          dx = fx * cos + ax * by;
          dy = fy * cos + ay * by;
          dz = fz * cos + az * by;
        }
        const l = each[k - 1] * much[k - 1];
        b[0] = a[0] + dx * l;
        b[1] = a[1] + dy * l;
        b[2] = a[2] + dz * l;
        // and lies on the skirt, or off it
        const { off } = now[k],
          into = (b[0] - at[k][0]) * off[0] + (b[1] - at[k][1]) * off[1];
        if (into < 0) {
          b[0] -= off[0] * into;
          b[1] -= off[1] * into;
        }
      }
    for (let k = 1; k <= JOINTS; k++)
      for (let c = 0; c < 3; c++) v[k][c] = (x[k][c] - old[k][c]) / step;
  };

  return {
    /** Lets them hang still from the next pose on. */
    still() {
      states.fill(null);
    },
    /** `clings`: they stay on the skirt as it swings to and fro. */
    follow(placed, seconds, clings = false) {
      const gap = before === null ? -1 : seconds - before;
      before = seconds;
      const turned = new Map();
      for (const [j, q] of back) turned.set(j, multiply(placed.q[j], q));
      return ties.flatMap((tie, which) => {
        const now = carried(tie, placed, turned);
        let state = states[which];
        const leap = state
          ? long(minus(now[0].place, state.now[0].place))
          : Infinity;
        if (!state || gap < 0 || gap > LONGEST || leap > LEAP + 4 * gap)
          state = states[which] = {
            x: now.map(({ place }) => [...place]),
            v: now.map(() => [0, 0, 0]),
            rise: 0,
            lift: 0,
            wind: 0,
            now,
          };
        else if (gap > 0 && clings) {
          for (let k = 0; k <= JOINTS; k++) {
            const by = k ? 1 - Math.exp((-gap * JOINTS) / (TRAILS * k)) : 1;
            for (let c = 0; c < 3; c++) {
              // up and down they go with the knot at once
              if (k && c === 2)
                state.x[k][c] += now[0].place[c] - state.now[0].place[c];
              state.x[k][c] += (now[k].place[c] - state.x[k][c]) * by;
              state.v[k][c] = 0;
            }
          }
          state.rise = state.lift = state.wind = 0;
        } else if (gap > 0) {
          const rise = (now[0].place[2] - state.now[0].place[2]) / gap,
            steps = Math.ceil(gap / STEP);
          // how fast the knot is speeding up or slowing down, without the jitter of frames
          const ease = 1 - Math.exp(-gap / 0.03);
          state.lift += ((rise - state.rise) / gap - state.lift) * ease;
          state.rise = rise;
          state.wind +=
            (max(0, -rise - STOOP) - state.wind) * (1 - Math.exp(-gap / 0.1));
          state.gap = gap;
          // the skirt draws the cloth out and in a little: so far it gives
          state.much = lengths[which].map((l, k) =>
            min(
              1.15,
              max(0.85, long(minus(now[k + 1].place, now[k].place)) / l),
            ),
          );
          for (let s = 1; s <= steps; s++)
            fall(
              state,
              state.now,
              now,
              which,
              seconds - gap + (gap * s) / steps,
              gap / steps,
              s / steps,
            );
        }
        state.now = now;
        return Array.from({ length: JOINTS }, (_, k) => {
          const hangs = rotate(
            now[k].turn,
            minus(tie.line[k + 1], tie.line[k]),
          );
          return {
            p: [...state.x[k]],
            q: multiply(
              swing(hangs, minus(state.x[k + 1], state.x[k])),
              now[k].turn,
            ),
          };
        });
      });
    },
  };
}
