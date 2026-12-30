/**
 * Where the skin of the legs ends inside the pants. How long those are is a gene, and there is one
 * skin for all. On a docent with long ones it reaches up to the calf, which comes through the cloth
 * as soon as a knee bends; on one with the shortest it ends, on the inner side, before the hem. So
 * it goes by each docent's own hem: it is drawn up until it ends well inside, and above the hem it
 * narrows towards the bone. From below one still looks up at a leg.
 *
 * And the pants inside the skirt: a thigh that swings forward in a walk or a run came through its
 * front. Above each docent's own skirt hem they are slimmer all round.
 *
 * And the skin of the arms inside the sleeves, which came through them when an arm was raised.
 */
import { cross, dot, smooth, unit } from "./KitMath.js";

const FROM = 0.01, // from so far above the hem, in the kit's metres,
  UNTIL = 0.045, // to so far above it
  LEFT = 0.45, // the leg narrows to this part of its width
  INSIDE = 0.025, // and the skin ends no lower than this above the hem;
  GIVES = 0.07; // so much of it is stretched for that
const SLIMMER = 0.014, // metres off the pants, from the outside to the bone, where the skirt hides them,
  BEGINS = -0.012, // from here to
  WHOLLY = 0.022; // here above its hem
const ARM = { from: 0.008, until: 0.04, left: 0.6 }; // as for the legs, inward from the end of a sleeve
const LEG = 0.45, // below this height at rest there is nothing but legs
  PARTS = 16, // neither edge is level: heights are taken in so many directions round the leg
  UNEVEN = 0.035; // and an edge is nowhere further than this from its end

/** Where the middle of a leg is at a height: along the bones from foot to hip. */
function middle_of(kit, joints, side) {
  const line = ["foot", "calf", "thigh"].map((bone) => {
    const j = kit.joint[`${bone}_${side}`];
    return j === undefined ? null : joints.subarray(j * 3, j * 3 + 3);
  });
  if (line.includes(null)) return null;
  return (z) => {
    const [a, b] = z < line[1][2] ? line : line.slice(1),
      t = Math.min(1, Math.max(0, (z - a[2]) / (b[2] - a[2])));
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
}

/**
 * The edge of something round a leg, `ends` 1 for its upper one and -1 for its lower: a function
 * giving its height in a direction from the middle. `points`: [[x, y, z]] from the middle.
 */
function edge_of(points, ends) {
  const turn = (x, y) =>
      ((Math.atan2(y, x) / (2 * Math.PI) + 1) % 1) * PARTS - 0.5,
    at = (k) => (k + PARTS) % PARTS,
    list = new Array(PARTS).fill(-Infinity);
  for (const [x, y, z] of points) {
    const k = at(Math.round(turn(x, y)));
    list[k] = Math.max(list[k], z * ends);
  }
  const most = Math.max(...list),
    // where no point of the edge is, one of its neighbours'; and of what is near, the least
    known = list.map((z) => (z < most - UNEVEN ? Infinity : z)),
    near = known.map((z, k) => Math.min(z, known[at(k + 1)], known[at(k - 1)]));
  for (let k = 0; k < PARTS; k++)
    if (near[k] === Infinity) near[k] = most - UNEVEN;
  return (x, y) => {
    const t = turn(x, y),
      k = Math.floor(t),
      a = near[at(k)],
      b = near[at(k + 1)];
    return (a + (b - a) * (t - k)) * ends;
  };
}

/** Changes the skin in `parts` (positions of one individual, before it is scaled). */
export function tuck_legs(kit, parts, joints) {
  const { body, capri } = parts;
  if (!body || !capri) return;
  const rest = kit.parts.body.position;
  for (const side of ["l", "r"]) {
    const middle = middle_of(kit, joints, side);
    if (!middle) continue;
    const way = Math.sign(joints[kit.joint[`calf_${side}`] * 3]),
      from_middle = (list, i) => {
        const [x, y] = middle(list[i + 2]);
        return [list[i] - x, list[i + 1] - y, list[i + 2]];
      },
      cloth = [],
      skin = [];
    for (let i = 0; i < capri.length; i += 3)
      if (capri[i] * way > 0) cloth.push(from_middle(capri, i));
    for (let i = 0; i < body.length; i += 3)
      if (rest[i + 2] < LEG && rest[i] * way > 0) skin.push(i);
    if (!cloth.length || !skin.length) continue;
    const hem = edge_of(cloth, -1),
      end = edge_of(
        skin.map((i) => from_middle(body, i)),
        1,
      );
    for (const i of skin) {
      const [x, y, z] = from_middle(body, i),
        low = hem(x, y),
        top = end(x, y),
        up =
          Math.max(0, low + INSIDE - top) *
          Math.min(1, Math.max(0, (z - top) / GIVES + 1)),
        [cx, cy] = middle(z + up),
        keep = 1 - (1 - LEFT) * smooth(low + FROM, low + UNTIL, z + up);
      if (!up && keep === 1) continue;
      body[i] = cx + x * keep;
      body[i + 1] = cy + y * keep;
      body[i + 2] = z + up;
    }
  }
}

/** Changes the pants in `parts`, as `tuck_legs` does the skin; the skirt stays. */
export function slim_thighs(kit, parts, joints) {
  const { capri, skirt } = parts;
  if (!capri || !skirt) return;
  const centre = [0, 1].map(
      (c) =>
        ["l", "r"].reduce(
          (sum, side) =>
            sum + (joints[kit.joint[`thigh_${side}`] * 3 + c] ?? 0),
          0,
        ) / 2,
    ),
    points = [];
  for (let i = 0; i < skirt.length; i += 3)
    points.push([skirt[i] - centre[0], skirt[i + 1] - centre[1], skirt[i + 2]]);
  const hem = edge_of(points, -1);
  for (const side of ["l", "r"]) {
    const middle = middle_of(kit, joints, side);
    if (!middle) continue;
    const way = Math.sign(joints[kit.joint[`calf_${side}`] * 3]);
    for (let i = 0; i < capri.length; i += 3) {
      if (capri[i] * way <= 0) continue;
      const z = capri[i + 2],
        low = hem(capri[i] - centre[0], capri[i + 1] - centre[1]),
        by = SLIMMER * smooth(low + BEGINS, low + WHOLLY, z);
      if (!by) continue;
      const [x, y] = middle(z),
        far = Math.hypot(capri[i] - x, capri[i + 1] - y),
        keep = Math.max(0.6, 1 - by / far);
      capri[i] = x + (capri[i] - x) * keep;
      capri[i + 1] = y + (capri[i + 1] - y) * keep;
    }
  }
}

const arms = new WeakMap();
/** Once per kit: the points of the skin and of the tunic that go with an upper arm or what hangs on it. */
function arms_of(kit) {
  if (arms.has(kit)) return arms.get(kit);
  const made = {};
  for (const side of ["l", "r"]) {
    const own = new Set(
      ["upperarm", "lowerarm", "lowerarm_twist_01"].map(
        (bone) => kit.joint[`${bone}_${side}`],
      ),
    );
    const list = ({ count, joints, weights } = {}) => {
      const out = [];
      for (let v = 0; joints && weights && v < count; v++) {
        let much = 0;
        for (let k = v * 4; k < v * 4 + 4; k++)
          if (own.has(joints[k])) much += weights[k];
        if (much > 127) out.push(v * 3);
      }
      return out;
    };
    made[side] = {
      skin: list(kit.parts.body),
      sleeve: list(kit.parts.bodice),
    };
  }
  arms.set(kit, made);
  return made;
}

/** Narrows the skin of the arms where the sleeves hide it, as `tuck_legs` does that of the legs. */
export function tuck_arms(kit, parts, joints) {
  const { body, bodice } = parts;
  if (!body || !bodice) return;
  for (const [side, { skin, sleeve }] of Object.entries(arms_of(kit))) {
    const [a, b] = ["upperarm", "lowerarm"].map((bone) => {
      const j = kit.joint[`${bone}_${side}`];
      return j === undefined ? null : joints.subarray(j * 3, j * 3 + 3);
    });
    if (!a || !b || !skin.length || !sleeve.length) continue;
    // along the arm, and two ways across it
    const along = unit([0, 1, 2].map((c) => b[c] - a[c])),
      across = unit(cross(along, [0, 1, 0])),
      other = cross(along, across);
    const seen = (list, i) => {
      const d = [0, 1, 2].map((c) => list[i + c] - a[c]);
      return [dot(d, across), dot(d, other), dot(d, along)];
    };
    const end = edge_of(
      sleeve.map((i) => seen(bodice, i)),
      1,
    );
    for (const i of skin) {
      const [x, y, t] = seen(body, i),
        to = end(x, y),
        by = (1 - ARM.left) * (1 - smooth(to - ARM.until, to - ARM.from, t));
      if (!by) continue;
      for (let c = 0; c < 3; c++)
        body[i + c] -= (across[c] * x + other[c] * y) * by;
    }
  }
}
