/**
 * The shadows of a docent on what it stands on. A docent is a few rounded rods here (feet, legs,
 * trunk, arms, head), which follow its joints, and for every point of the floor near its feet a shader works
 * out how much of the light they take: of the light from all sides, which is what darkens the floor
 * right beside the feet, and of the lamps, which cast a shadow away from them, softer with distance.
 *
 * It costs four triangles a docent, where a shadow map would draw everyone again for every lamp. Only the floor
 * receives shadows, not the docents: hard shadows in the cheeks make a kind face look grim.
 */
import * as THREE from "three";

export const REACH = 1.1; // metres from the feet; toward it the shadow fades
const DECK = 0.175; // radius of a pedestal's top, where one stands
const ABOVE = 0.0015; // metres over what it falls on
const LAMPS = 2;
const EVEN = 0.5; // the light from all sides counts so much, or the lamps' shadows would hardly show

/**
 * The rods: from a point that goes with one joint to a point that goes with another, and how thick.
 * A point is a joint, and where it is beside it, in metres of a docent of 1.29 m; `floor`: that high
 * above the sole instead. Left side; the right one is its mirror image.
 */
const heel = { joint: "foot_l", by: [0.006, 0.03], floor: 0.027 },
  inner = { joint: "foot_l", to: "toe_big_01_l", by: [0, 0.01], floor: 0.026 },
  outer = {
    joint: "foot_l",
    to: "toe_pinky_02_l",
    by: [-0.01, 0.03],
    floor: 0.024,
  };
const SIDE = [
  [heel, inner, 0.027],
  [heel, outer, 0.024],
  [inner, { joint: "toe_big_02_l", by: [0, -0.01], floor: 0.021 }, 0.021],
  [outer, { joint: "toe_pinky_02_l", by: [0, 0], floor: 0.019 }, 0.019],
  [{ joint: "foot_l" }, { joint: "calf_l" }, 0.036],
  [{ joint: "calf_l" }, { joint: "thigh_l" }, 0.058],
  [{ joint: "upperarm_l" }, { joint: "lowerarm_l" }, 0.034],
  [{ joint: "lowerarm_l" }, { joint: "middle_01_l" }, 0.028],
];
const MIDDLE = [
  [{ joint: "pelvis", by: [0, 0, -0.1] }, { joint: "spine_03" }, 0.12],
  [
    { joint: "head", by: [0, 0, 0.06] },
    { joint: "head", by: [0, 0, 0.1] },
    0.12,
  ],
];
const other = (name) => name?.replace(/_l$/, "_r");
const mirrored = ({ by, ...point }) => ({
  ...point,
  joint: other(point.joint),
  ...(point.to ? { to: other(point.to) } : {}),
  ...(by ? { by: [-by[0], ...by.slice(1)] } : {}),
});
export const RODS = [
  ...SIDE,
  ...SIDE.map(([a, b, thick]) => [mirrored(a), mirrored(b), thick]),
  ...MIDDLE,
];

/**
 * The rods of one docent: { joints, points, thick }, two ends each, points as their joints see them.
 * `joint`: number by name; `body`: its joints at rest, `head` and `rest` (places and turns).
 */
export function rods_of(joint, { head, rest }, height) {
  const size = height / 1.29,
    joints = [],
    points = [],
    thick = [],
    turn = new THREE.Quaternion();
  const end = ({ joint: name, to = name, by = [0, 0, 0], floor }) => {
    const j = joint[name],
      at = new THREE.Vector3(...head[joint[to]]);
    at.x += by[0] * size;
    at.y += by[1] * size;
    at.z = floor === undefined ? at.z + (by[2] ?? 0) * size : floor * size;
    at.sub(new THREE.Vector3(...head[j]));
    joints.push(j);
    points.push(at.applyQuaternion(turn.set(...rest[j]).invert()));
  };
  for (const [a, b, r] of RODS) {
    if (
      [a, b].some((e) => !(e.joint in joint) || !((e.to ?? e.joint) in joint))
    )
      continue;
    end(a);
    end(b);
    thick.push(r * size);
  }
  return { joints, points, thick };
}

/**
 * How much each lamp adds to the light on a level floor, as shares of all of it: { ambient,
 * lamps: [{ ahead, share }] }, `ahead` the direction to the lamp. The strongest cast shadows,
 * the others count as light from all sides.
 */
export function floor_light({ sky, lamps }) {
  const given = lamps
    .map((lamp) => {
      const ahead = lamp.position.clone().normalize();
      return { ahead, share: Math.max(0, ahead.y) * lamp.intensity };
    })
    .sort((a, b) => b.share - a.share);
  const all = given.reduce(
    (sum, { share }) => sum + share,
    sky.intensity * EVEN,
  );
  if (all <= 0) return { ambient: 1, lamps: [] };
  const cast = given
    .slice(0, LAMPS)
    .map(({ ahead, share }) => ({ ahead, share: share / all }));
  return {
    ambient: 1 - cast.reduce((sum, { share }) => sum + share, 0),
    lamps: cast,
  };
}

const VERTEX = `
varying vec3 vPlace;
void main() {
  vec4 place = modelMatrix * vec4(position, 1.0);
  vPlace = place.xyz;
  gl_Position = projectionMatrix * viewMatrix * place;
}`;
const FRAGMENT = `
uniform vec4 rods[${RODS.length * 2}]; // one end and the thickness, the other end
uniform vec3 middle; // between the feet
uniform float reach, front, deck, strength, soft, ambient;
uniform vec4 lamps[${LAMPS}]; // direction to it, its share
varying vec3 vPlace;

void main() {
  vec2 from = vPlace.xz - middle.xz;
  float fade = 1.0 - smoothstep(0.35 * reach, reach, length(from));
  if (fade <= 0.0 || vPlace.z > front) discard;
  float open = 1.0;
  float lit[${LAMPS}];
  for (int l = 0; l < ${LAMPS}; l++) lit[l] = 1.0;
  for (int i = 0; i < ${RODS.length}; i++) {
    vec4 rod = rods[2 * i];
    if (rod.w <= 0.0) continue;
    vec3 a = rod.xyz - vPlace, ab = rods[2 * i + 1].xyz - rod.xyz;
    float long2 = max(dot(ab, ab), 1e-6);
    // from all sides: what a ball at the nearest point of the rod hides
    vec3 near = a + ab * clamp(-dot(a, ab) / long2, 0.0, 1.0);
    float far = max(length(near), rod.w);
    open *= 1.0 - clamp(near.y / far, 0.0, 1.0) * rod.w * rod.w / (far * far);
    for (int l = 0; l < ${LAMPS}; l++) {
      if (lamps[l].w <= 0.0) continue;
      // how close the way to the lamp passes by the rod
      vec3 ahead = lamps[l].xyz;
      float along = dot(ab, ahead), away = dot(a, ahead);
      float t = clamp((along * away - dot(a, ab)) / max(long2 - along * along, 1e-6), 0.0, 1.0);
      vec3 there = a + ab * t;
      float s = dot(there, ahead);
      if (s <= 0.0) continue;
      vec3 beside = there - ahead * s;
      float blur = 0.004 + soft * s;
      // rounded off at the middle of the rod, or its line would show in the blur
      float by = sqrt(dot(beside, beside) + 0.3 * blur * blur) - rod.w;
      // a thin rod far up hides only a part of the lamp
      lit[l] *= 1.0 - (1.0 - smoothstep(-blur, blur, by)) * min(1.0, 1.4 * rod.w / blur);
    }
  }
  float light = ambient * open;
  for (int l = 0; l < ${LAMPS}; l++) light += lamps[l].w * lit[l];
  float dark = 1.0 - pow(clamp(light, 0.0, 1.0), strength);
  float rim = deck > 0.0 ? 1.0 - smoothstep(deck - 0.004, deck, length(from)) : 1.0;
  gl_FragColor = vec4(0.0, 0.0, 0.0, dark * fade * rim);
}`;

/** Shadows for the docents of a scene. `create(rods)` for each; `set_light` for all. */
export function create_stage_shadows() {
  const plane = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    shared = {
      strength: { value: 1 },
      soft: { value: 0.25 },
      ambient: { value: 1 },
      lamps: {
        value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, 1, 0)),
      },
    };
  return {
    /** `lights`: { sky, lamps }; `strength`: 1 is as it would be; `soft`: 0 is hard. */
    set_light(lights, strength, soft) {
      const now = floor_light(lights);
      shared.strength.value = strength;
      shared.soft.value = soft;
      shared.ambient.value = now.ambient;
      shared.lamps.value.forEach((to, i) => {
        const lamp = now.lamps[i];
        if (lamp) to.set(...lamp.ahead, lamp.share);
        else to.set(0, 1, 0, 0);
      });
    },
    create({ joints, points, thick }) {
      const root = new THREE.Group(),
        rods = Array.from(
          { length: RODS.length * 2 },
          () => new THREE.Vector4(),
        ),
        middle = new THREE.Vector3(),
        at = new THREE.Vector3(),
        front = { value: Infinity };
      thick.forEach((r, i) => (rods[2 * i].w = r));
      const receiver = (deck) => {
        const material = new THREE.ShaderMaterial({
          vertexShader: VERTEX,
          fragmentShader: FRAGMENT,
          uniforms: {
            ...shared,
            rods: { value: rods },
            middle: { value: deck ? new THREE.Vector3() : middle },
            reach: { value: REACH },
            front: deck ? { value: 1e6 } : front,
            deck: { value: deck },
          },
          transparent: true,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(plane, material);
        mesh.scale.setScalar(deck || REACH);
        mesh.frustumCulled = false;
        mesh.renderOrder = -1; // the hair and the light of an arrival come over it
        root.add(mesh);
        return mesh;
      };
      const floor = receiver(0),
        top = receiver(DECK);
      return {
        root,
        /** `place`: of the pedestal; `level`, `deck`: heights of the floor and of the pedestal's top; `edge`: z where the floor ends. */
        stand(place, { level, deck, edge }) {
          front.value = edge ?? 1e6;
          floor.position.y = level + ABOVE;
          top.visible = deck !== null;
          top.position.set(place.x, (deck ?? 0) + ABOVE, place.z);
          top.material.uniforms.middle.value.copy(top.position);
        },
        /** Follows the joints, whose places in the world have to be up to date. */
        follow(bones) {
          for (let i = 0; i < joints.length; i++) {
            const { x, y, z } = at
              .copy(points[i])
              .applyMatrix4(bones[joints[i]].matrixWorld);
            rods[i].x = x;
            rods[i].y = y;
            rods[i].z = z;
          }
          // the first rod of each side begins at the heel
          const right = SIDE.length * 2;
          middle.set(
            (rods[1].x + rods[right + 1].x) / 2,
            0,
            (rods[1].z + rods[right + 1].z) / 2,
          );
          floor.position.x = middle.x;
          floor.position.z = middle.z;
        },
        dispose() {
          floor.material.dispose();
          top.material.dispose();
          root.removeFromParent();
        },
      };
    },
    dispose: () => plane.dispose(),
  };
}
