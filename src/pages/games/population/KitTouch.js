/**
 * What a fingertip does to the cloth it touches: the cloth gives way around it, and is whole again as the finger leaves. Nothing is
 * kept in a movement: how deep the dimple is follows, in every frame, from where the finger is (`create_press`), so it comes and goes as
 * softly as the hand does. Only hands that sign are asked for (`signs` of a pose, ../pose/SignPose.js).
 */
import { normals_of } from "./KitGenes.js";
import { chain, inverse, multiply, rotate } from "./KitMovement.js";

const WORN = ["bodice", "skirt"]; // what a finger can press
export const MOST = 10; // fingers at a time
const REACH = 0.05; // metres round a finger in which cloth is looked for
const HAND = 0.26; // round a wrist: all that its fingers can touch
const NEAR = 0.007; // over which the surface is smoothed, so that a wrinkle does not make a finger jump
const SKIN = 0.002; // a fingertip goes on beyond its bone by this much
const DEEPEST = 0.009; // metres that cloth gives way
const THROUGH = [0.02, 0.035]; // a finger that is so deep in the body is a fault of the sign, and no dimple
const DIGITS = ["thumb", "index", "middle", "ring", "pinky"];
const { exp, hypot, max, min } = Math;
const minus = (a, b) => a.map((x, k) => x - b[k]);
const plus = (a, b) => a.map((x, k) => x + b[k]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const smooth = (a, b, x) => {
  const t = min(1, max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The cloth of one individual at rest, to be touched: places, normals, and what each point follows. */
export function cloth_of(kit, parts) {
  const worn = WORN.filter((name) => parts[name] && kit.parts[name]?.joints),
    join = (Type, pick) => {
      const lists = worn.map(pick),
        out = new Type(lists.reduce((sum, list) => sum + list.length, 0));
      let at = 0;
      for (const list of lists) {
        out.set(list, at);
        at += list.length;
      }
      return out;
    };
  const at = join(Float32Array, (name) => parts[name]),
    normals = join(Float32Array, (name) =>
      normals_of(parts[name], kit.parts[name].index, kit.parts[name].source),
    ),
    four = (key) => (name) =>
      kit.parts[name][key].subarray(0, (parts[name].length / 3) * 4),
    joints = join(Uint8Array, four("joints")),
    weights = join(Uint8Array, four("weights")),
    // points that no triangle uses are not cloth: they have no outside, and a dimple without one would take all of the cloth away
    real = Array.from({ length: at.length / 3 }, (_, v) => v).filter(
      (v) => hypot(...normals.subarray(v * 3, v * 3 + 3)) > 0.5,
    ),
    pick = (list, wide) =>
      list.constructor.from(
        { length: real.length * wide },
        (_, i) => list[real[Math.floor(i / wide)] * wide + (i % wide)],
      );
  return {
    at: pick(at, 3),
    normals: pick(normals, 3),
    joints: pick(joints, 4),
    weights: pick(weights, 4),
    skin: parts.body,
  };
}

/** How each joint of a pose has gone from where it is at rest. */
export function moves_of(body, { turns, places }) {
  const known = new Map();
  return (joint) => {
    if (!known.has(joint)) {
      const { p, q } = chain(body, turns, places, joint);
      known.set(joint, { p, q: multiply(q, inverse(body.rest[joint])) });
    }
    return known.get(joint);
  };
}

/** The end of a finger in a pose: { tip, tail, wide }, the middle of its round end, a point in it farther back, and its radius. */
export function fingertip(body, side, digit, move) {
  const { axes, fingers } = body.hands[side],
    { joints, places, parts } = fingers[digit],
    joint = joints[2],
    { p, q } = move(joint),
    wrist = body.head[body.joint[`hand_${side}`]],
    { wide, thick, long } = parts[2],
    radius = (wide + thick) / 2;
  // along the hand, where the palm faces, to the thumb
  const at = (point) =>
      plus(
        p,
        rotate(
          q,
          minus(
            plus(
              wrist,
              [0, 1, 2].map(
                (k) =>
                  point[0] * axes[0][k] +
                  point[1] * axes[1][k] +
                  point[2] * axes[2][k],
              ),
            ),
            body.head[joint],
          ),
        ),
      ),
    back = (far) =>
      at(places[3].map((x, k) => x + ((places[2][k] - x) * far) / (long || 1)));
  return { tip: back(radius - SKIN), tail: back(0.75 * long), wide: radius };
}

/**
 * The surface of the cloth near a point in a pose: `near(point)` answers { far, at, out, way }: how far the point is before the cloth (less than 0:
 * within), where that is on the cloth at rest, which way is out there, and out of the cloth as it is now; or null, where there is none.
 */
export function surface_of(body, move) {
  const { at, normals, joints, weights } = body.cloth,
    bones = ["spine_03", "pelvis"]
      .map((name) => body.joint[name])
      .filter((j) => j !== undefined);
  const posed = new Map();
  const carried = (v) => {
    if (!posed.has(v)) {
      const from = [at[v * 3], at[v * 3 + 1], at[v * 3 + 2]],
        out = [normals[v * 3], normals[v * 3 + 1], normals[v * 3 + 2]],
        to = [0, 0, 0],
        way = [0, 0, 0];
      let whole = 0;
      for (let c = v * 4; c < v * 4 + 4; c++) {
        const share = weights[c];
        if (!share) continue;
        const { p, q } = move(joints[c]),
          a = rotate(q, minus(from, body.head[joints[c]])),
          b = rotate(q, out);
        whole += share;
        for (let k = 0; k < 3; k++) {
          to[k] += share * (a[k] + p[k]);
          way[k] += share * b[k];
        }
      }
      posed.set(v, {
        from,
        out,
        to: to.map((x) => x / (whole || 1)),
        way: way.map((x) => x / (whole || 1)),
      });
    }
    return posed.get(v);
  };
  /** Points of the cloth at rest that can be near, for each bone: as the chest and the hips see them. */
  const round_about = (point, reach, among = null) =>
    bones.map((bone, which) => {
      const { p, q } = move(bone),
        [x, y, z] = plus(rotate(inverse(q), minus(point, p)), body.head[bone]),
        most = among ? among[which].length : at.length / 3,
        found = [];
      for (let k = 0; k < most; k++) {
        const v = among ? among[which][k] : k,
          a = at[v * 3] - x,
          b = at[v * 3 + 1] - y,
          c = at[v * 3 + 2] - z;
        if (a * a + b * b + c * c < reach * reach) found.push(v);
      }
      return found;
    });
  const near = (point, among) => {
    const some = [...new Set(round_about(point, REACH, among).flat())].map(
        carried,
      ),
      far = some.map(({ to }) => hypot(...minus(point, to))),
      least = far.reduce((a, b) => min(a, b), Infinity);
    if (least > REACH) return null;
    let sum = 0,
      high = 0;
    const from = [0, 0, 0],
      out = [0, 0, 0],
      way = [0, 0, 0];
    some.forEach((one, i) => {
      const share = exp((least * least - far[i] * far[i]) / (NEAR * NEAR));
      if (share < 1e-4) return;
      sum += share;
      high += share * dot(minus(point, one.to), one.way);
      for (let k = 0; k < 3; k++) {
        from[k] += share * one.from[k];
        out[k] += share * one.out[k];
        way[k] += share * one.way[k];
      }
    });
    const unit = (v) => v.map((x) => x / (hypot(...v) || 1));
    return {
      far: high / sum,
      at: from.map((x) => x / sum),
      out: unit(out),
      way: unit(way),
    };
  };
  return { near, round_about };
}

/** How much cloth can give way at a place of it at rest before it lies on the skin. */
export function room_at({ cloth }, [x, y, z]) {
  const { skin } = cloth;
  let least = Infinity;
  for (let i = 0; i < skin.length; i += 3) {
    const a = skin[i] - x,
      b = skin[i + 1] - y,
      c = skin[i + 2] - z;
    least = min(least, a * a + b * b + c * c);
  }
  return Math.sqrt(least);
}

const deep = (far, wide) => {
  const in_it = wide - far;
  return in_it <= 0 ? 0 : min(DEEPEST, in_it) * (1 - smooth(...THROUGH, in_it));
};

/** The dimples of a pose, [{ at, tail, out, deep, deep_tail }], in the space of the cloth at rest; none, if no hand of it signs. */
export function touches_of(body, pose) {
  if (!pose.signs?.length || !body.cloth || !body.hands) return [];
  const move = moves_of(body, pose),
    { near, round_about } = surface_of(body, move),
    found = [];
  for (const side of pose.signs) {
    // what is round the whole hand once, and of that what is near each finger
    const about_it = round_about(move(body.joint[`hand_${side}`]).p, HAND);
    for (const digit of about_it.flat().length ? DIGITS : []) {
      const { tip, tail, wide } = fingertip(body, side, digit, move),
        a = near(tip, about_it);
      if (!a) continue;
      const b = near(tail, about_it),
        one = {
          at: a.at,
          tail: b?.at ?? a.at,
          out: a.out,
          deep: deep(a.far, wide),
          deep_tail: b ? deep(b.far, wide) : 0,
        };
      if ((one.deep > 0 || one.deep_tail > 0) && hypot(...one.out) > 0.5)
        found.push(one);
    }
  }
  return found;
}

// -- how it is drawn
/** How far the cloth has given way at a place of it at rest; stretched, it comes up from the finger like a tent, in faint folds. */
const DENT = `
uniform int touchCount;
uniform vec4 touchAt[${MOST}]; // w: how deep
uniform vec4 touchTail[${MOST}];
uniform vec3 touchOut[${MOST}];
float dent_of(vec3 p, int i) {
  vec3 along = touchTail[i].xyz - touchAt[i].xyz, n = touchOut[i];
  float t = clamp(dot(p - touchAt[i].xyz, along) / max(dot(along, along), 1e-9), 0.0, 1.0);
  vec3 off = p - touchAt[i].xyz - along * t;
  float up = dot(off, n);
  off -= n * up;
  float r = length(off), deep = mix(touchAt[i].w, touchTail[i].w, smoothstep(0.0, 1.0, t));
  float tent = exp(-(sqrt(r * r + 0.000036) - 0.006) / 0.013);
  // the folds run out from the very end of the finger
  vec3 from = p - touchAt[i].xyz;
  from -= n * dot(from, n);
  float far = length(from);
  vec3 u = normalize(cross(n, abs(n.z) < 0.9 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0)));
  float round_it = atan(dot(from, cross(n, u)) + 1e-7, dot(from, u));
  float fold = cos(5.0 * round_it + 1.6 * sin(round_it + 0.7)) * smoothstep(0.005, 0.016, far) * (1.0 - smoothstep(0.03, 0.06, far));
  return deep * tent * (1.0 + 0.55 * fold) * (1.0 - smoothstep(0.045, 0.07, r)) * (1.0 - smoothstep(0.03, 0.05, abs(up)));
}`;
/** Adds dimples to the shader of a cloth; `uniforms`: of `create_press`. */
export function press_cloth(shader, uniforms) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      `#include <common>
varying vec3 vClothAt;${DENT}`,
    )
    .replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
  vClothAt = position;
  for (int i = 0; i < ${MOST}; i++) {
    if (i >= touchCount) break;
    transformed -= touchOut[i] * dent_of(position, i);
  }`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "#include <common>",
      `#include <common>
varying vec3 vClothAt;${DENT}`,
    )
    .replace(
      "#include <normal_fragment_maps>",
      `#include <normal_fragment_maps>
  if (touchCount > 0) {
    float dented = 0.0;
    for (int i = 0; i < ${MOST}; i++) {
      if (i >= touchCount) break;
      dented += dent_of(vClothAt, i);
    }
    // the slope of the dimple, finer than the points of the cloth
    vec3 alongX = dFdx(-vViewPosition), alongY = dFdy(-vViewPosition);
    vec3 acrossX = cross(alongY, normal), acrossY = cross(normal, alongX);
    float whole = dot(alongX, acrossX);
    normal = normalize(abs(whole) * normal + sign(whole) * (dFdx(dented) * acrossX + dFdy(dented) * acrossY));
    diffuseColor.rgb *= 1.0 - 0.4 * smoothstep(0.0, 0.009, dented); // less light gets in there
  }`,
    );
}

/** What one individual's cloth is pressed by: `uniforms` for `press_cloth`, `follow(pose)` before it is drawn. */
export function create_press(body) {
  const uniforms = {
    touchCount: { value: 0 },
    touchAt: { value: new Float32Array(MOST * 4) },
    touchTail: { value: new Float32Array(MOST * 4) },
    touchOut: { value: new Float32Array(MOST * 3) },
  };
  return {
    uniforms,
    follow(pose) {
      const touches = touches_of(body, pose).slice(0, MOST);
      uniforms.touchCount.value = touches.length;
      touches.forEach(({ at, tail, out, deep: a, deep_tail }, i) => {
        uniforms.touchAt.value.set([...at, a], i * 4);
        uniforms.touchTail.value.set([...tail, deep_tail], i * 4);
        uniforms.touchOut.value.set(out, i * 3);
      });
    },
  };
}
