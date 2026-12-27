/**
 * The lacrimal caruncle: the small, moist, pink mound in the inner corner of each eye, and the
 * flat crescent of skin beside it (plica semilunaris) that ends on the white. Together they fill
 * the corner between the lids, from where the lines of the lashes meet (`lash_lines`), as wide
 * as the lids leave open there. They hang on the ball: when it turns toward the nose they go
 * with it, in under the corner of the lids, and when it turns away the fold is drawn out.
 */
import { colour_of } from "./KitGenes.js";
import { dense_change } from "./KitFile.js";
import { random_of } from "./KitHair.js";
import { half_of } from "./KitLids.js";
import { smooth } from "./KitMath.js";

// a sheet that lines the corner and ends in the fold, and the mound upon it
const STEPS = 15, // of the sheet, from the corner toward the iris
  ACROSS = 14, // and from the lower lid to the upper one
  SHEET = (STEPS + 1) * (ACROSS + 1),
  RINGS = 8, // of the mound
  AROUND = 22,
  PER = SHEET + RINGS * AROUND + 1;
export const CARUNCLES = 2;
// for an eye as wide as 45 mm between its corners
const WIDE = 0.045,
  BACK = 0.0052, // it begins so far behind the corner of the lids, under the skin
  FAR = 0.0043, // and goes so far toward the iris
  HOLLOW = 0.03, // its edge toward the iris is hollow, by this part
  MIDDLE = 0.0011, // of the mound, from the corner
  LONG = 0.002, // half of the mound, toward the iris
  ROUND = 1.45, // and up and down, as a multiple, if the lids leave room
  HIGH = 0.0012, // off the ball
  FILM = 0.00012, // the crescent
  UNDER = 0.0006, // its rim is in the ball
  BEYOND = 1.25; // it goes on under the lids
const UNFOLDS = 0.0026; // the fold toward the iris, when the eye turns out
const TUCK = 0.0075, // as far as it goes in with the ball: then all of it is under the skin
  LOWER = 0.3; // what is left of its height there
/** The shapes that take it along, by `turned_in` (KitGaze.js), not by a movement's values. */
export const TUCKS = ["tuckLeft", "tuckRight"];
const SHUT = 0.006; // it gives way to a lid that closes, as the ball does
const PINK = [0.5, 0.125, 0.09], // as light, not as on a screen
  PALE = [0.4, 0.29, 0.265];

const minus = (a, b) => a.map((x, k) => x - b[k]),
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  unit = (v) => {
    const l = Math.hypot(...v) || 1;
    return v.map((x) => x / l);
  },
  cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];

/**
 * Lists for a mesh of both, as `lash_surface` gives them, or null for a kit without lash lines.
 * `faces`: which face shapes it follows: true, a list of names, or false.
 */
export function caruncle_surface(kit, genome, shape, id, faces) {
  const lines = kit.lash_lines,
    part = kit.parts.body;
  if (!lines || kit.joint.eye_l === undefined) return null;
  const n = CARUNCLES * PER,
    rng = random_of(`${id} caruncle`),
    skin = colour_of({ hsv: ["skin.h", "skin.s", "skin.v"] }, genome, 0),
    dark = 1 - Math.max(...skin);
  const out = {
      count: n,
      position: new Float32Array(n * 3),
      normal: new Float32Array(n * 3),
      color: new Float32Array(n * 3),
      uv: new Float32Array(n * 2),
      joints: new Uint8Array(n * 4),
      weights: new Uint8Array(n * 4),
      index: [],
      pieces: CARUNCLES,
      moves: {},
    },
    corners = [],
    drawn = new Float32Array(n), // how far each place goes along with the ball
    tucked = [new Float32Array(n * 3), new Float32Array(n * 3)], // half way, and all
    rates = [];
  const at = (v) => Array.from(shape.parts.body.subarray(v * 3, v * 3 + 3));
  ["l", "r"].forEach((side, eye) => {
    const joint = kit.joint[`eye_${side}`],
      centre = Array.from(shape.joints.subarray(joint * 3, joint * 3 + 3)),
      upper = lines[`upper_${side}`],
      lower = lines[`lower_${side}`];
    // the corner nearer to the nose
    const ends = [upper[0], upper.at(-1)].sort(
        (a, b) => Math.abs(at(a)[0]) - Math.abs(at(b)[0]),
      ),
      corner = at(ends[0]),
      size = Math.hypot(...minus(at(ends[1]), corner)) / WIDE;
    // the ball where the mound will be
    const eyes = shape.parts.eyes;
    let ball = 0,
      near = 0;
    for (let i = 0; i < eyes.length; i += 3) {
      const v = [eyes[i], eyes[i + 1], eyes[i + 2]];
      if (Math.hypot(...minus(v, corner)) > 0.02 * size) continue;
      const r = Math.hypot(...minus(v, centre));
      // of the two balls, this one
      if (r > 1.3 * Math.hypot(...minus(corner, centre))) continue;
      ball += r;
      near += 1;
    }
    ball = near ? ball / near : Math.hypot(...minus(corner, centre)) - 0.0008;
    // out of the ball, along the middle of the opening, and up
    const out_of = unit(minus(corner, centre)),
      ahead = [upper[2], lower[2], upper[3], lower[4]]
        .map((v) => minus(at(v), corner))
        .reduce((sum, v) => sum.map((x, k) => x + v[k] / 4), [0, 0, 0]),
      inward = unit(ahead.map((x, k) => x - out_of[k] * dot(ahead, out_of))),
      up = cross(out_of, inward).map((x) => x * (side === "l" ? 1 : -1)),
      own = size * (0.92 + 0.2 * rng.next()),
      first = eye * PER;
    /** The surface at (x toward the iris, y up), in metres on the ball. */
    const place = (x, y, high) => {
      const way = unit(
        out_of.map((o, k) => o * ball + inward[k] * x + up[k] * y),
      );
      return way.map((w, k) => centre[k] + w * (ball + high));
    };
    // the lids, as seen from the middle of the ball: heights over the way toward the iris
    const flat = (line) =>
      line
        .map((v) => {
          const d = unit(minus(at(v), centre));
          return [dot(d, inward) * ball, dot(d, up) * ball];
        })
        .sort((a, b) => a[0] - b[0]);
    const lids = [flat(lower), flat(upper)].map((line) => (x) => {
      const k = Math.max(
          1,
          line.findIndex(([far]) => far > x),
        ),
        [a, b] = [line[k - 1], line[k]];
      return (
        a[1] +
        ((b[1] - a[1]) * Math.max(0, x - a[0])) / Math.max(1e-6, b[0] - a[0])
      );
    });
    const gap = (x) => {
      const [low, high] = lids.map((lid) => lid(x));
      return {
        mid: (low + high) / 2,
        half: Math.max(0.0046 * own, (high - low) / 2),
      };
    };
    const xm = MIDDLE * own,
      hill = gap(xm),
      tall = Math.min(
        hill.half * 0.9,
        LONG * own * ROUND * (0.92 + 0.16 * rng.next()),
      ),
      ym = hill.mid - hill.half * 0.08; // the upper lid covers more
    // the lids shade it, the upper one more; deep in the corner it is darkest
    const shade_at = (x, v) =>
      (1 - 0.4 * dark) *
      (1 - 0.5 * smooth(0.1, 1, v)) *
      (1 - 0.2 * smooth(0.4, 1, -v)) *
      (0.5 + 0.5 * smooth(-0.0002, 0.0026, x / own));
    const far_in = TUCK * own;
    rates.push(ball / far_in);
    const store = (k, [x, y, high], pale, shade) => {
      const p = place(x, y, high);
      [0.5, 1].forEach((t, i) =>
        tucked[i].set(
          minus(place(x - far_in * t, y, high * (1 - (1 - LOWER) * t)), p),
          k * 3,
        ),
      );
      out.position.set(p, k * 3);
      out.color.set(
        PINK.map(
          (c, n) =>
            ((c + (PALE[n] - c) * pale) * 0.85 + skin[n] * 0.15) * shade,
        ),
        k * 3,
      );
      for (const key of ["joints", "weights"])
        out[key].set(part[key].subarray(ends[0] * 4, ends[0] * 4 + 4), k * 4);
    };
    for (let i = 0; i <= STEPS; i++)
      for (let j = 0; j <= ACROSS; j++) {
        const u = i / STEPS,
          v = (2 * j) / ACROSS - 1,
          x = (-BACK + u * (BACK + FAR * (1 - HOLLOW * (1 - v * v)))) * own,
          { mid, half } = gap(x),
          y = mid + v * half * BEYOND,
          far = Math.hypot((x - xm) / (LONG * own), (y - ym) / tall),
          // the mound throws a little shade about its foot
          foot = Math.exp(-(((far - 0.95) / 0.3) ** 2)),
          aside = (x - xm) / (LONG * own); // toward the iris it pales
        store(
          first + i * (ACROSS + 1) + j,
          [x, y, FILM - (FILM + UNDER) * smooth(0.86, 1, u)],
          smooth(0.95, 1.6, far) * smooth(-0.5, 0.9, aside),
          shade_at(x, v) * (1 - 0.25 * foot),
        );
        drawn[first + i * (ACROSS + 1) + j] = smooth(0.55, 1, u);
      }
    const turn = (rng.next() - 0.5) * 0.35, // it leans, each in its own way
      swell = rng.next() * 6.28;
    const dome = (ring, k) => {
      const t = ring / RINGS,
        angle = (k * 2 * Math.PI) / AROUND,
        // not quite an oval
        wide = 1 + 0.05 * Math.sin(2 * angle + swell),
        a = Math.cos(angle) * t * wide * LONG * own,
        b = Math.sin(angle) * t * wide * tall,
        x = xm + a - turn * b,
        y = ym + b + turn * a,
        // small lumps: it has glands and fine hairs
        lump = (rng.next() - 0.5) * 0.00009 * own * (1 - t);
      store(
        first + SHEET + (ring ? 1 + (ring - 1) * AROUND + k : 0),
        [x, y, HIGH * own * (1 - t * t) ** 0.9 + lump - 0.0001 * t],
        0,
        shade_at(x, (y - ym) / hill.half) * (1 - 0.22 * smooth(0.6, 1, t)),
      );
    };
    dome(0, 0);
    for (let ring = 1; ring <= RINGS; ring++)
      for (let k = 0; k < AROUND; k++) dome(ring, k);
    const face = (a, b, c) =>
      side === "l" ? out.index.push(a, b, c) : out.index.push(a, c, b);
    for (let i = 0; i < STEPS; i++)
      for (let j = 0; j < ACROSS; j++) {
        const a = first + i * (ACROSS + 1) + j,
          b = a + ACROSS + 1;
        face(a, b, b + 1);
        face(a, b + 1, a + 1);
      }
    const top = first + SHEET;
    for (let k = 0; k < AROUND; k++) {
      const next = (k + 1) % AROUND;
      face(top, top + 1 + k, top + 1 + next);
      for (let ring = 0; ring < RINGS - 1; ring++) {
        const a = top + 1 + ring * AROUND + k,
          b = top + 1 + ring * AROUND + next;
        face(a, a + AROUND, b + AROUND);
        face(a, b + AROUND, b);
      }
    }
    corners.push({
      corner: ends[0],
      back: out_of.map((x) => -x),
      inward,
      own,
      side,
    });
  });
  // -- its light
  for (let f = 0; f < out.index.length; f += 3) {
    const [a, b, c] = out.index
      .slice(f, f + 3)
      .map((v) => Array.from(out.position.subarray(v * 3, v * 3 + 3)));
    const m = cross(minus(b, a), minus(c, a));
    for (const v of out.index.slice(f, f + 3))
      for (let k = 0; k < 3; k++) out.normal[v * 3 + k] += m[k];
  }
  for (let v = 0; v < n; v++)
    out.normal.set(
      unit(Array.from(out.normal.subarray(v * 3, v * 3 + 3))),
      v * 3,
    );
  if (!faces) return out;
  // -- it goes with the corner of the lids, and back when they shut
  for (const [name, change] of Object.entries(part.morphs)) {
    if (faces !== true && !faces.includes(name)) continue;
    const lift = shape.moves?.[name],
      dense = lift ?? dense_change(change, part.count);
    let list = null;
    corners.forEach(({ corner, back, inward, own, side }, eye) => {
      const by = lift ? 1 : shape.gain[corner] * shape.scale,
        far =
          name === `eyeBlink${side === "l" ? "Left" : "Right"}`
            ? SHUT
            : name === `eyeSquint${side === "l" ? "Left" : "Right"}`
              ? SHUT * 0.2
              : 0,
        move = [0, 1, 2].map((k) => dense[corner * 3 + k] * by + back[k] * far),
        unfold =
          name === `eyeLookOut${side === "l" ? "Left" : "Right"}`
            ? UNFOLDS * own
            : 0;
      if (Math.hypot(...move) < 2e-5 && !unfold) return;
      list ??= new Float32Array(n * 3);
      for (let v = eye * PER; v < (eye + 1) * PER; v++)
        list.set(
          move.map(
            (x, k) =>
              x +
              back[k] * 0.12 * unfold * drawn[v] +
              inward[k] * unfold * drawn[v],
          ),
          v * 3,
        );
    });
    if (list) out.moves[name] = list;
  }
  // -- and in with the ball, on a curve: the way half way there is a shape of its own
  TUCKS.forEach((name, eye) => {
    const [half, all] = tucked.map((list) =>
      list.map((x, i) => (Math.floor(i / 3 / PER) === eye ? x : 0)),
    );
    out.moves[name] = all;
    out.moves[half_of(name)] = half.map((x, i) => x - all[i] / 2);
  });
  /** How much of the tuck a ball asks for that has turned in so far (radians). */
  out.tuck = (eye, turned) => Math.min(1, Math.max(0, turned * rates[eye]));
  return out;
}
