/**
 * The smile. The model's own only slides the corners of the mouth; here the cheeks take part, as the
 * muscles that raise the corners lie in them: the skin beside the mouth goes along, and
 * less and less so further out; the cheek rises and bulges; and between it and the lips the skin folds in
 * (nasolabial fold), across the line of the mouth. The older a docent is, the deeper
 * the fold and the higher it reaches, up to the wing of the nose, and it shows a little at rest.
 *
 * The form is that of the mesh; the bottom of the fold, too fine for it, is worked out per pixel.
 * Lengths are those of the kit's own face, in metres, x to the docent's left, z up.
 */
import { dense_change } from "./KitFile.js";
import { normals_of } from "./KitGenes.js";
import { hold_jaw } from "./KitJaw.js";
import { neighbours } from "./KitLids.js";
import { arch_of, lay_lips } from "./KitLipArc.js";
import { smooth } from "./KitMath.js";
import { lining_of, lip_edges, lips_of } from "./KitMouth.js";
import { keep_room } from "./KitNose.js";

const { hypot, max, min, exp } = Math;

/** A smooth line through points, five steps from one to the next. */
function curve(points) {
  const at = (k) => points[min(points.length - 1, max(0, k))];
  return points.flatMap((p, k) =>
    k === points.length - 1
      ? [p]
      : [0, 0.2, 0.4, 0.6, 0.8].map((t) =>
          p.map((b, c) => {
            const [a, d, e] = [at(k - 1)[c], at(k + 1)[c], at(k + 2)[c]];
            return (
              b +
              0.5 *
                t *
                (d -
                  a +
                  t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a)))
            );
          }),
        ),
  );
}

// the fold on the left: from the top of the wing of the nose past the corner of the mouth
const FOLD = curve([
  [0.028, -0.174, 1.1],
  [0.034, -0.173, 1.091],
  [0.042, -0.172, 1.08],
  [0.049, -0.164, 1.067],
  [0.052, -0.157, 1.054],
  [0.049, -0.156, 1.042],
]);
const FOLD_FROM = [0.008, 0.024]; // from the corner of the mouth: no fold yet; all of it
const REACH = 0.055; // so far from the fold the cheek takes part
const BULGE = 0.013; // how far the cheek comes out
// the cheek gathers into a round ball beside the wing of the nose: its middle on the left, and how far it reaches sideways and upward
const APPLE = [0.06, -0.165, 1.084];
const APPLE_REACH = [0.021, 0.021];
const APPLE_HIGH = 0.0195; // how far it stands out at least from the cheek about it (at rest some 5 mm, as faces are round),
const APPLE_GAINS = 0.0125; // how much more than at rest,
const APPLE_MOST = 0.015; // and the most that is added to get there
const SINKS = 0.0022; // how far the fold goes in
const AGES = [0.55, 0.95]; // of the gene `age`: a fold only beside the mouth; all of it
const SOFTENS = 40; // passes over a ledge
const LEDGE = [0.03, 0.15]; // 1 - cosine between neighbouring normals: round; as sharp as can be
const SMILES = ["mouthSmileLeft", "mouthSmileRight"];

// The lips lie on the teeth: in the middle they stay, and bend away only toward the corners. How far they go along with these, by their place between
// middle (0) and corner (1): that, to this power
const BEND = 3;
const CORNERS = ["mouthDimple", "mouthStretch"].flatMap((name) => [
  `${name}Left`,
  `${name}Right`,
]);
// what else moves in a smile, and would take the skin of the chin along
const BESIDE = ["mouthLowerDown", "cheekSquint"].flatMap((name) => [
  `${name}Left`,
  `${name}Right`,
]);
const LIPS = [0.006, 0.02]; // metres from the edge of a lip: goes along with it; no more
const EVEN = [0.003, 0.012, 0.026]; // metres from the corner of the mouth: the skin out there is evened most in the middle of these
const UPRIGHT = 0.36; // so much above the edge of the upper lip, for each metre along the skin
const PUSHES = [0.012, 0.03]; // metres from the edge: there it holds; no more
const PUSHES_INSIDE = [0.024, 0.03];
// what a stretched mouth would lose, in metres
const FULL = 0.003; // the lower lip stays round, out and over toward the teeth
const CORNER = 0.0024; // the cheek at the corners of the mouth is thick
const END = [0.006, 0.002]; // the opening ends round: so long, so high to each side
const known = new WeakMap(),
  lips = new WeakMap();

/** Vertices about the mouth: which lip they go with, and how much. */
function about_lips(part) {
  if (!lips.has(part)) {
    const edge = lip_edges(part),
      near = [];
    if (edge.upper.length > 2 && edge.lower.length > 2) {
      const wide = max(
        ...edge.upper.map((i) => Math.abs(part.position[i * 3])),
      );
      for (const [i, { lip, far }] of lips_of(part))
        if (far < LIPS[1] && Math.abs(part.position[i * 3]) < 1.3 * wide)
          near.push([i, lip, 1 - smooth(...LIPS, far), far]);
    }
    lips.set(part, { edge, near });
  }
  return lips.get(part);
}

/** One coordinate of a row of vertices as a function of x. */
function level(row, list, c) {
  const at = row
    .map((i) => [list[i * 3], list[i * 3 + c]])
    .sort((a, b) => a[0] - b[0]);
  return (x) => {
    let k = 1;
    while (k < at.length - 1 && at[k][0] < x) k++;
    const [a, b] = [at[k - 1], at[k]],
      t = min(1, max(0, (x - a[0]) / (b[0] - a[0] || 1)));
    return a[1] + (b[1] - a[1]) * t;
  };
}

/**
 * A smile draws the upper lip upright against the teeth. The model lifts its edge more than the skin above, so that a lip that
 * hangs at rest would be squashed, and turn inside out: here the skin stands above the edge.
 */
function raise_lip(part, moved, scale) {
  const { edge, near } = about_lips(part);
  if (!near.length) return;
  const depth = lining_of(part),
    rest = part.position,
    wide = max(...edge.upper.map((i) => Math.abs(rest[i * 3]))),
    after = new Float32Array(moved.length);
  for (const i of edge.upper) {
    after[i * 3] = rest[i * 3];
    after[i * 3 + 2] = moved[i * 3 + 2];
  }
  const height = level(edge.upper, after, 2);
  for (const [i, { lip, far }] of lips_of(part)) {
    if (lip !== "upper") continue;
    const inside = (depth.get(i) ?? -1) > 0,
      x = rest[i * 3],
      lacks = height(x) + UPRIGHT * far * scale - moved[i * 3 + 2];
    if (lacks > 0)
      moved[i * 3 + 2] +=
        lacks *
        (1 - smooth(...(inside ? PUSHES_INSIDE : PUSHES), far)) *
        (1 - smooth(1, 1.3, Math.abs(x) / wide));
  }
}

/**
 * Gives the lips and the corners of a smiling mouth their thickness back. Changes `moved`, the skin in the smile; `body`, `normal`: at rest.
 */
export function round_mouth(part, normal, body, moved, scale) {
  const { edge, near } = about_lips(part);
  if (!near.length) return;
  const rest_of = (i, c) => body[i * 3 + c],
    depth = lining_of(part),
    rest = part.position,
    wide = max(...edge.upper.map((i) => Math.abs(rest[i * 3]))),
    ends = [1, -1].map((side) =>
      max(...[...edge.upper, ...edge.lower].map((i) => moved[i * 3] * side)),
    ),
    line = {
      upper: level(edge.upper, moved, 2),
      lower: level(edge.lower, moved, 2),
    },
    pushed = [];
  for (const [i, name, , far] of near) {
    const s = depth.get(i) ?? -1, // behind the edge of the lip, or before it
      x = rest[i * 3],
      side = x < 0 ? 1 : 0,
      place = Math.abs(x) / wide,
      corner = smooth(0.7, 1, place),
      lip = smooth(-0.012, -0.003, s) * (1 - smooth(0.002, 0.008, s));
    const out = name === "lower" ? lip * FULL * (1 - smooth(0.6, 1, place)) : 0,
      thick = lip * CORNER * corner * (1 - smooth(1, 1.25, place)); // outward, not into the opening
    // along the opening from its end: an ellipse, that runs out into the lips
    const at = max(0, ends[side] - Math.abs(moved[i * 3])) / scale,
      from = max(0.0006, at),
      half = END[1] * Math.sqrt(1 - (1 - min(1, from / END[0])) ** 2),
      open = (line.upper(moved[i * 3]) - line.lower(moved[i * 3])) / scale,
      ends_here = 1 - smooth(END[0], END[0] * 4, from),
      // so much more where the lips lie over each other; the skin about them goes along with that, or it would fold
      round =
        ends_here *
        (half * (1 - smooth(0.002, 0.01, Math.abs(s))) +
          max(0, -open / 2) * (1 - smooth(0.006, 0.02, far)));
    pushed.push([i, out, thick, name === "upper" ? round : -round]);
  }
  for (const [i, out, thick, up] of pushed) {
    const flat = hypot(normal[i * 3], normal[i * 3 + 1]);
    for (let c = 0; c < 3; c++)
      moved[i * 3 + c] +=
        normal[i * 3 + c] * (out + (c < 2 ? thick : 0)) * scale;
    if (flat < 0.3) moved[i * 3 + 1] -= thick * (1 - flat / 0.3) * 0.5 * scale;
    moved[i * 3 + 2] += up * scale;
  }
  // outside the corners the skin is drawn into a crease with a knob at its end: even it out
  const beside = neighbours(part),
    points = [1, -1].map((side) =>
      edge.upper.reduce((a, b) =>
        rest[b * 3] * side > rest[a * 3] * side ? b : a,
      ),
    ),
    skin = [];
  for (const [i] of near.length ? lips_of(part) : [])
    if ((depth.get(i) ?? -1) < 0) {
      const from = min(
          ...points.map((v) =>
            hypot(...[0, 1, 2].map((c) => rest[v * 3 + c] - rest[i * 3 + c])),
          ),
        ),
        much =
          smooth(EVEN[0], EVEN[1], from) * (1 - smooth(EVEN[1], EVEN[2], from));
      if (much > 0.02) skin.push([i, much * 0.6]);
    }
  for (let pass = 0; pass < 12; pass++)
    for (const [i, much] of skin)
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (const v of beside[i]) sum += moved[v * 3 + c] - rest_of(v, c);
        const mean = sum / beside[i].size;
        moved[i * 3 + c] += (mean - (moved[i * 3 + c] - rest_of(i, c))) * much;
      }
}

/**
 * Gives a movement of the mouth's corners to the lips between them as a curve, not as two straight lines that meet in
 * the middle. Changes `moved`, the skin after it; `body`: before.
 */
export function curve_lips(part, body, moved) {
  const { edge, near } = about_lips(part);
  if (!near.length) return;
  const change = moved.map((x, k) => x - body[k]),
    lines = {};
  for (const [name, row] of Object.entries(edge)) {
    const rest = part.position,
      ends = [-1, 1].map((side) => max(...row.map((i) => rest[i * 3] * side))),
      // the movement along the edge, by place in the kit's own face
      along = [1, 2].map((c) => {
        const at = new Float32Array(change.length);
        for (const i of row) {
          at[i * 3] = rest[i * 3];
          at[i * 3 + c] = change[i * 3 + c];
        }
        return level(row, at, c);
      });
    lines[name] = (x) => {
      const side = x < 0 ? -1 : 1,
        end = ends[x < 0 ? 0 : 1],
        by = min(1, Math.abs(x) / end) ** BEND;
      return along.map((of) => of(0) + (of(end * side) - of(0)) * by - of(x));
    };
  }
  for (const [i, name, much] of near) {
    const [dy, dz] = lines[name](part.position[i * 3]);
    moved[i * 3 + 1] += dy * much;
    moved[i * 3 + 2] += dz * much;
  }
}

/** The ball of the cheek on each side: vertices with how much they belong to it (over 0), or to what lies about it (0). */
function apples_of(part, off, outside) {
  return [1, -1].map((side) => {
    const out = [];
    for (let i = 0; i < part.count; i++) {
      const [x, y, z] = part.position.subarray(i * 3, i * 3 + 3);
      if (!outside[i] || x * side <= 0 || off[i] <= 0 || y > -0.1) continue;
      const r = hypot(
        hypot(x * side - APPLE[0], y - APPLE[1]) / APPLE_REACH[0],
        (z - APPLE[2]) / APPLE_REACH[1],
      );
      if (r < 2.2)
        out.push([
          i,
          exp(-r * r) * (1 - smooth(1.5, 2.2, r)) * (1 - exp(-off[i] / 0.005)),
          r,
        ]);
    }
    return out;
  });
}

/** Rounds the cheeks of a smile, each docent's as much as it lacks. Changes `moved`, the skin in the smile; `body`, `normal`: at rest. */
export function round_cheeks(apples, normal, body, moved, scale) {
  for (const apple of apples) {
    const way = [0, 0, 0];
    for (const [i, much] of apple)
      for (let c = 0; c < 3; c++) way[c] += normal[i * 3 + c] * much;
    const long = hypot(...way);
    if (!long) continue;
    // how far the ball stands out from what lies about it
    const proud = (skin) => {
        const mean = (list) => {
          let [sum, all] = [0, 0];
          for (const [i, by] of list) {
            for (let c = 0; c < 3; c++)
              sum += (skin[i * 3 + c] * way[c] * by) / long;
            all += by;
          }
          return all ? sum / all : 0;
        };
        return (
          mean(apple.filter(([, , r]) => r < 0.6)) -
          mean(apple.filter(([, , r]) => r > 1.4).map(([i]) => [i, 1]))
        );
      },
      rest = proud(body),
      smiling = proud(moved),
      wanted = max(APPLE_HIGH * scale, rest + APPLE_GAINS * scale),
      adds = min(APPLE_MOST * scale, max(0, wanted - smiling));
    for (const [i, much] of apple)
      for (let c = 0; c < 3; c++)
        moved[i * 3 + c] +=
          ((0.6 * way[c]) / long + 0.4 * normal[i * 3 + c]) * much * adds;
  }
}

/** For each vertex of the skin: how far off the fold it is (over 0: cheek) and where along it. */
function places(part) {
  const { position, source, index } = part,
    normal = normals_of(position, index, source),
    off = new Float32Array(part.count).fill(1),
    along = new Float32Array(part.count),
    outside = new Uint8Array(part.count);
  const lengths = FOLD.slice(1).map((p, k) =>
      hypot(...p.map((x, c) => x - FOLD[k][c])),
    ),
    whole = lengths.reduce((a, b) => a + b);
  for (let i = 0; i < part.count; i++) {
    const [x, y, z] = position.subarray(i * 3, i * 3 + 3),
      side = x < 0 ? -1 : 1,
      p = [x * side, y, z];
    if (y > -0.05 || z < 0.98 || z > 1.18) continue;
    // not the inside of the mouth
    const out = [p[0], y + 0.06, 0],
      facing =
        (normal[i * 3] * side * out[0] + normal[i * 3 + 1] * out[1]) /
        hypot(...out);
    outside[i] = facing < 0.05 ? 0 : 1;
    let best = Infinity,
      before = 0;
    lengths.forEach((l, k) => {
      const a = FOLD[k],
        b = FOLD[k + 1],
        ab = b.map((v, c) => v - a[c]),
        ap = p.map((v, c) => v - a[c]),
        dot = ap.reduce((sum, v, c) => sum + v * ab[c], 0) / (l * l),
        t = min(1, max(0, dot)),
        [dx, dy, dz] = ap.map((v, c) => v - ab[c] * t),
        flat = hypot(dx, dz),
        // near the line as seen from the front, so that it runs evenly over the skin; further off in space
        d = hypot(flat, dy * smooth(0.008, 0.03, flat));
      if (d < best) {
        best = d;
        // which side of the line it is on, seen from the front
        const cheek = ap[0] * -ab[2] + ap[2] * ab[0] > 0;
        off[i] = cheek ? d : -d;
        along[i] =
          (before +
            l *
              min(
                k === lengths.length - 1 ? Infinity : 1,
                max(k ? 0 : -Infinity, dot),
              )) /
          whole;
      }
      before += l;
    });
  }
  // the skin turns sharply beside the nose, and the line with it: even it out
  const near = neighbours(part),
    line = [];
  for (let i = 0; i < part.count; i++)
    if (outside[i] && Math.abs(off[i]) < 0.02 && along[i] > -0.3) line.push(i);
  for (let pass = 0; pass < 6; pass++) {
    const was = off.slice();
    for (const i of line) {
      let sum = 0,
        n = 0;
      for (const k of near[i])
        if (outside[k] && was[k] < 0.5) {
          sum += was[k];
          n++;
        }
      if (n) off[i] = 0.5 * was[i] + (0.5 * sum) / n;
    }
  }
  return { off, along, outside };
}

/** Once per kit: the smiles of the model, with cheeks that go along. */
function smiles_of(kit) {
  if (known.has(kit)) return known.get(kit);
  const part = kit.parts.body;
  let made = null;
  if (SMILES.every((name) => part.morphs?.[name])) {
    const { off, along, outside } = places(part),
      near = neighbours(part);
    const free = [];
    for (let i = 0; i < part.count; i++)
      if (outside[i] && off[i] > 0 && off[i] < REACH) free.push(i);
    const moves = SMILES.map((name) => {
      const move = dense_change(part.morphs[name], part.count).slice(),
        side = name.endsWith("Left") ? 1 : -1,
        own = free.filter((i) => part.position[i * 3] * side > 0);
      // the cheek hangs between the mouth, which moves, and the rest of the face, which does not
      for (let pass = 0; pass < 160; pass++)
        for (const i of own)
          for (let c = 0; c < 3; c++) {
            let sum = 0;
            for (const k of near[i]) sum += move[k * 3 + c];
            move[i * 3 + c] = sum / near[i].size;
          }
      return move;
    });
    // beside the mouth and below its corner, not the lips
    const soft = Array.from(off).flatMap((d, i) => {
      const much =
        smooth(-0.011, -0.003, d) *
        (1 - smooth(0.035, REACH, d)) *
        smooth(0.1, 0.4, along[i]) *
        (1 - smooth(2, 2.6, along[i]));
      return outside[i] && much > 0.01 ? [[i, much]] : [];
    });
    made = {
      off,
      along,
      outside,
      moves,
      soft,
      apples: apples_of(part, off, outside),
    };
  }
  known.set(kit, made);
  return made;
}

/**
 * Full or low cheeks can push the skin beside the mouth over itself: a sharp ledge, that crumples
 * in a smile. This rounds such ledges off, in place, and leaves alone what is round.
 */
function round_ledges({ index, source }, near, soft, skin) {
  const normal = normals_of(skin, index, source);
  let sharp = new Map();
  for (const [i] of soft) {
    let most = 0;
    for (const k of near[i])
      most = max(
        most,
        1 -
          normal[i * 3] * normal[k * 3] -
          normal[i * 3 + 1] * normal[k * 3 + 1] -
          normal[i * 3 + 2] * normal[k * 3 + 2],
      );
    sharp.set(i, smooth(...LEDGE, most));
  }
  // and what is beside them
  for (let pass = 0; pass < 4; pass++) {
    const next = new Map();
    for (const [i, much] of sharp) {
      let most = much;
      for (const k of near[i]) most = max(most, 0.85 * (sharp.get(k) ?? 0));
      next.set(i, most);
    }
    sharp = next;
  }
  const active = soft.flatMap(([i, much]) => {
    const by = much * sharp.get(i);
    return by > 0.02 ? [[i, 0.6 * by]] : [];
  });
  // in and out again, so that the cheek stays as full as it was
  for (let pass = 0; pass < SOFTENS; pass++)
    for (const way of [1, -0.85])
      for (const [i, by] of active)
        for (let c = 0; c < 3; c++) {
          let sum = 0;
          for (const k of near[i]) sum += skin[k * 3 + c];
          skin[i * 3 + c] += (sum / near[i].size - skin[i * 3 + c]) * by * way;
        }
}

/** Rounds the ledges of a face at rest. Changes `body`, as the kit's genes have shaped it. */
export function soften_cheeks(kit, body) {
  const smiles = smiles_of(kit);
  if (smiles)
    round_ledges(kit.parts.body, neighbours(kit.parts.body), smiles.soft, body);
}

export const fold_age = (age) => smooth(...AGES, age);
/** How much of the fold there is at a place along it (0 at the nose, 1 below the mouth). */
const there = (along, old) =>
  smooth(0.16 - 0.22 * old, 0.46 - 0.24 * old, along) *
  (1 - smooth(0.7 + 0.1 * old, 1 + 0.08 * old, along));

/**
 * The smiles of one docent: `moves` for each, in place of the model's, how the light on the skin
 * `turns` when both are whole, and per vertex the place about the `fold`. `normal`: its skin's.
 */
export function smile_shapes(kit, shape, normal, age) {
  const smiles = smiles_of(kit);
  if (!smiles) return null;
  const part = kit.parts.body,
    body = shape.parts.body,
    { off, along, outside } = smiles,
    old = fold_age(age),
    { scale, gain } = shape,
    position_of = (i, c) => part.position[i * 3 + c],
    beside_corner = (i) => {
      const end = ends[position_of(i, 0) < 0 ? 1 : 0];
      return end
        ? smooth(
            ...FOLD_FROM,
            hypot(...end.map((x, c) => position_of(i, c) - x)),
          )
        : 1;
    },
    near = neighbours(part),
    all = body.slice(),
    beside = (i, side) =>
      outside[i] && part.position[i * 3] * side > 0 && off[i] < REACH,
    moves = {};
  // the smile with its cheeks: they are fullest a finger's breadth from the fold, and steep toward it
  SMILES.forEach((name, eye) => {
    const from = smiles.moves[eye];
    for (let i = 0; i < part.count; i++) {
      const k = i * 3,
        d = off[i],
        cheek =
          d > 0 && beside(i, eye ? -1 : 1)
            ? BULGE *
              smooth(-0.15, 0.4, along[i]) *
              (1 - smooth(0.65, 1.3, along[i])) *
              (1 - exp(-d / 0.007)) *
              (1 - smooth(0.02, REACH, d))
            : 0;
      for (let c = 0; c < 3; c++)
        all[k + c] +=
          (from[k + c] + normal[k + c] * cheek + (c === 2 ? 0.5 * cheek : 0)) *
          gain[i] *
          scale;
    }
  });
  round_ledges(part, near, smiles.soft, all);
  curve_lips(part, body, all);
  keep_room(part, body, all);
  const spread = all.slice(),
    arch = arch_of(shape.parts.teeth);
  lay_lips(part, arch, all, scale, { before: body });
  const laid = all.slice();
  round_cheeks(smiles.apples, normal, body, all, scale);
  round_mouth(part, normal, body, all, scale);
  raise_lip(part, all, scale);
  hold_jaw(part, body, all);
  // then the skin sinks into the fold; not where that meets the corner of the mouth, which is round
  const { edge } = about_lips(part),
    ends = [1, -1].map((side) => {
      const at = [...edge.upper].sort(
        (a, b) => (position_of(b, 0) - position_of(a, 0)) * side,
      )[0];
      return at === undefined ? null : [0, 1, 2].map((c) => position_of(at, c));
    });
  for (let i = 0; i < part.count; i++) {
    if (!outside[i] || Math.abs(off[i]) > 0.02) continue;
    const sinks =
      SINKS *
      (0.6 + 0.4 * old) *
      there(along[i], old) *
      exp(-((off[i] / 0.0045) ** 2)) *
      beside_corner(i) *
      scale;
    for (let c = 0; c < 3; c++) all[i * 3 + c] -= normal[i * 3 + c] * sinks;
  }
  // each side has its own; in the middle of the face both have their part
  SMILES.forEach((name, eye) => {
    const from = smiles.moves[eye],
      other = smiles.moves[1 - eye],
      move = new Float32Array(from.length);
    for (let i = 0; i < part.count; i++) {
      const whole = all.subarray(i * 3, i * 3 + 3),
        a = hypot(from[i * 3], from[i * 3 + 1], from[i * 3 + 2]),
        b = hypot(other[i * 3], other[i * 3 + 1], other[i * 3 + 2]),
        mine = part.position[i * 3] * (eye ? -1 : 1) > 0 ? 1 : 0,
        share =
          Math.abs(part.position[i * 3]) > 0.02 || a + b < 1e-7
            ? mine
            : a / (a + b);
      for (let c = 0; c < 3; c++)
        move[i * 3 + c] = (whole[c] - body[i * 3 + c]) * share;
    }
    moves[name] = move;
  });
  // what else draws the corners of the mouth goes with the same curve
  for (const name of CORNERS) {
    if (!part.morphs[name]) continue;
    const from = dense_change(part.morphs[name], part.count),
      moved = body.map((x, k) => x + from[k] * gain[Math.floor(k / 3)] * scale);
    curve_lips(part, body, moved);
    // on from a smile, the way that the teeth go
    for (let k = 0; k < moved.length; k++) moved[k] += spread[k] - body[k];
    lay_lips(part, arch, moved, scale, { before: body });
    for (let k = 0; k < moved.length; k++) moved[k] += body[k] - laid[k];
    hold_jaw(part, body, moved);
    moves[name] = moved.map((x, k) => x - body[k]);
  }
  for (const name of BESIDE) {
    if (!part.morphs[name]) continue;
    const from = dense_change(part.morphs[name], part.count),
      moved = body.map((x, k) => x + from[k] * gain[Math.floor(k / 3)] * scale);
    hold_jaw(part, body, moved);
    moves[name] = moved.map((x, k) => x - body[k]);
  }
  const turns = normals_of(all, part.index, part.source);
  for (let i = 0; i < turns.length; i++) turns[i] -= normal[i];
  return { moves, turns, off, along, old };
}

/** What the skin's shader needs per vertex; `names`: the face shapes of the mesh, in order. */
export function smile_places({ source, position, count }, smile, names, total) {
  const turn = new Float32Array(total * 4),
    fold = new Float32Array(total * 3),
    [left, right] = SMILES.map((name) => names.indexOf(name));
  if (left < 0 || right < 0) return {};
  for (let i = 0; i < count; i++) {
    const s = source[i];
    turn.set(smile.turns.subarray(s * 3, s * 3 + 3), i * 4);
    // whole number: which shapes; the rest: how much of the left one
    turn[i * 4 + 3] =
      left + 128 * right + 0.98 * smooth(-0.012, 0.012, position[i * 3]);
    fold.set([smile.off[s] * 1000, smile.along[s], smile.old], i * 3);
  }
  return { smileTurn: turn, smileFold: fold };
}

/** The light of a smile, and the bottom of its fold, for a skin shader of Three.js. */
export function draw_smile(shader) {
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      `#include <common>
attribute vec4 smileTurn;
attribute vec3 smileFold;
varying vec4 vSmile; // mm off the fold, place along it, age, how much it smiles`,
    )
    .replace(
      "#include <beginnormal_vertex>",
      `#include <beginnormal_vertex>
  vSmile = vec4(smileFold, 0.0);
#ifdef USE_MORPHTARGETS
  float smileOf = floor(smileTurn.w), smileRight = floor(smileOf / 128.0);
  vSmile.w = mix(morphTargetInfluences[int(smileRight)], morphTargetInfluences[int(smileOf - 128.0 * smileRight)], fract(smileTurn.w) / 0.98);
#endif
  objectNormal = normalize(objectNormal + smileTurn.xyz * vSmile.w);`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "#include <common>",
      `#include <common>
varying vec4 vSmile;
float smileDepth(float off, float w) {
  float wide = 1.3 + w;
  return exp(-off * off / (wide * wide)) * 1.3 / wide;
}`,
    )
    .replace(
      "#include <color_fragment>",
      `#include <color_fragment>
  float smileFolds = 0.0;
  vec2 smileSlope = vec2(0.0);
  if (abs(vSmile.x) < 14.0) {
    float old = vSmile.z;
    float here = smoothstep(0.16 - 0.22 * old, 0.46 - 0.24 * old, vSmile.y)
      * (1.0 - smoothstep(0.7 + 0.1 * old, 1.0 + 0.08 * old, vSmile.y));
    smileFolds = here * mix(0.45 * old, 0.6 + 0.4 * old, clamp(vSmile.w, 0.0, 1.0));
    float dx = dFdx(vSmile.x), dy = dFdy(vSmile.x), w = 0.6 * length(vec2(dx, dy));
    float deep = smileDepth(vSmile.x, w);
    smileSlope = -smileFolds * vec2(smileDepth(vSmile.x + dx, w) - deep, smileDepth(vSmile.x + dy, w) - deep);
    // dark at the bottom, and a soft shade below the cheek
    float under = exp(-pow((vSmile.x + 1.5) / 5.0, 2.0));
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.48, 0.44), smileFolds * min(1.0, 0.7 * deep + 0.28 * under));
  }`,
    )
    .replace(
      "#include <normal_fragment_maps>",
      `#include <normal_fragment_maps>
  if (smileSlope != vec2(0.0)) {
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
    float det = dot(sx, r1);
    vec3 grad = sign(det) * 0.0011 * (smileSlope.x * r1 + smileSlope.y * r2);
    normal = normalize(abs(det) * normal - grad);
  }`,
    );
}
