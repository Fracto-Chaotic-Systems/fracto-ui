import * as THREE from "three";

/**
 * Where the head or the body would stand before the hand, the docent but for the arm that signs becomes a pale silhouette that one
 * sees through, without a face, and the arm fades into it above the elbow. Nobody is ever cut open.
 */
const HEAD = 0.14; // metres round the middle of the head
const HAIR = 0.23; // round a point behind it: that wide it is only there
const HAIR_BEHIND = 0.15;
const CHEST = 0.15;
const OVER = 0.03; // by which it has to change its mind, so that it does not flicker at the edge

const of_arm = (side) =>
  new RegExp(
    `^((upper|lower)arm|hand|thumb|index|middle|ring|pinky)(_.*)?_${side}$`,
  );

/** The triangles whose three corners follow a bone of the arm more than any other, and all the others; null if there are none. */
export function split_at_arm(index, joints, weights, is_arm) {
  const follows = (v) => {
    let most = 0,
      joint = -1;
    for (let k = 0; k < 4; k++)
      if (weights[v * 4 + k] > most) {
        most = weights[v * 4 + k];
        joint = joints[v * 4 + k];
      }
    return is_arm(joint);
  };
  const arm = [],
    rest = [];
  for (let i = 0; i < index.length; i += 3)
    ([0, 1, 2].every((k) => follows(index[i + k])) ? arm : rest).push(
      index[i],
      index[i + 1],
      index[i + 2],
    );
  return { arm: arm.length ? arm : null, rest: rest.length ? rest : null };
}

/**
 * Whether something round stands between the viewer and any of the points of a hand, or so near that the viewer would be in
 * it. Points as [x, y, z]; `before`: how it was until now.
 */
export function stands_before(viewer, points, middle, size, before = false) {
  const wide = size + (before ? OVER : 0),
    from = middle.map((x, k) => x - viewer[k]);
  if (Math.hypot(...from) < wide + 0.05) return true;
  return points.some((point) => {
    const to = point.map((x, k) => x - viewer[k]),
      // where the line of sight, no farther than the point, comes nearest to it
      t =
        from.reduce((sum, x, k) => sum + x * to[k], 0) /
        to.reduce((sum, x) => sum + x * x, 0),
      along = Math.min(1, Math.max(0, t));
    return Math.hypot(...from.map((x, k) => x - along * to[k])) < wide;
  });
}

const TONE = 0x3d5560;
const SEEN = 0.13; // how much of the silhouette is seen
const SURFACES = ["skin", "body", "cloth"]; // what a silhouette is made of: not eyes, teeth or hair

const FADES = [0.08, 0.4]; // of the way from the elbow to the shoulder: from here to there the arm goes over into the silhouette
/** Those of a list of triangles that are asked for by their corners. */
export function triangles(list, wanted) {
  const out = [];
  for (let i = 0; i < list.length; i += 3) {
    const corners = [list[i], list[i + 1], list[i + 2]];
    if (wanted(corners)) out.push(...corners);
  }
  return out;
}
const smooth = (t) => t * t * (3 - 2 * t);

/**
 * For one character: `update(camera, points)` shows it whole, or its arm with the silhouette of the rest. `background`: the colour
 * behind it.
 */
export function create_ghost(character, side, background) {
  const is_arm = (joint) =>
      of_arm(side).test(character.bones[joint]?.name ?? ""),
    parts = [],
    // first how deep it is, of all of it, then its tone, once: so nothing within it is seen
    depth = new THREE.MeshBasicMaterial({ colorWrite: false }),
    tone = new THREE.MeshBasicMaterial({
      color: TONE,
      transparent: true,
      opacity: SEEN,
      depthWrite: false,
      toneMapped: false,
    }),
    // over the upper arm, more and more
    veil = new THREE.MeshBasicMaterial({
      color: background,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
      toneMapped: false,
    }),
    ghosts = [],
    { head, joint } = character.body,
    [shoulder, elbow] = [`upperarm_${side}`, `lowerarm_${side}`].map(
      (name) => head[joint[name]],
    ),
    up = shoulder.map((x, k) => x - elbow[k]),
    long = up.reduce((sum, x) => sum + x * x, 0);
  /** How much of the arm is gone at each point: 0 below the elbow, 1 near the shoulder. */
  const gone = ({ array, count }) =>
    Float32Array.from({ length: count }, (_, v) => {
      const t =
        up.reduce((sum, x, k) => sum + x * (array[v * 3 + k] - elbow[k]), 0) /
        long;
      return smooth(
        Math.min(1, Math.max(0, (t - FADES[0]) / (FADES[1] - FADES[0]))),
      );
    });
  depth.transparent = true; // drawn after the arm, in the order said below
  const meshes = [];
  character.root.traverse((mesh) => mesh.isMesh && meshes.push(mesh));
  for (const mesh of meshes) {
    const { index, attributes } = mesh.geometry,
      { arm, rest } =
        mesh.isSkinnedMesh && index
          ? split_at_arm(
              index.array,
              attributes.skinIndex.array,
              attributes.skinWeight.array,
              is_arm,
            )
          : {};
    const buffer = (list) =>
      new THREE.BufferAttribute(new Uint32Array(list), 1);
    const much = arm && gone(attributes.position),
      // what is gone altogether is not drawn: it would hide the hand from who looks from below
      left =
        arm && triangles(arm, (corners) => corners.some((v) => much[v] < 0.99)),
      // the silhouette goes on where the arm fades
      faded = arm
        ? triangles(arm, (corners) => corners.every((v) => much[v] > 0.02))
        : [];
    parts.push({ mesh, whole: index, arm: left?.length ? buffer(left) : null });
    if (!rest || !SURFACES.includes(mesh.name)) continue;
    const geometry_of = (list) => {
      const geometry = new THREE.BufferGeometry();
      for (const name of ["position", "skinIndex", "skinWeight"])
        geometry.setAttribute(name, attributes[name]);
      geometry.setIndex(buffer(list));
      return geometry;
    };
    const silhouette = geometry_of([...rest, ...faded]),
      layers = [
        [silhouette, depth],
        [silhouette, tone],
      ];
    if (faded.length) {
      const over = geometry_of(
          triangles(faded, (corners) => corners.some((v) => much[v] < 0.99)),
        ),
        colour = new Float32Array(much.length * 4).fill(1);
      much.forEach((x, v) => (colour[v * 4 + 3] = x));
      over.setAttribute("color", new THREE.BufferAttribute(colour, 4));
      layers.unshift([over, veil]);
    }
    layers.forEach(([geometry, material]) => {
      const ghost = new THREE.SkinnedMesh(geometry, material);
      ghost.name = "ghost";
      ghost.frustumCulled = false;
      ghost.renderOrder = 5 + [veil, depth, tone].indexOf(material);
      ghost.visible = false;
      mesh.parent.add(ghost);
      ghost.bind(mesh.skeleton, mesh.bindMatrix);
      ghosts.push(ghost);
    });
  }
  let before = false;
  const at = new THREE.Vector3(),
    place = (name) =>
      at
        .setFromMatrixPosition(
          character.bones[character.body.joint[name]].matrixWorld,
        )
        .toArray();
  return {
    /** `points`: of the hand. */
    update(camera, points) {
      const viewer = camera.position.toArray(),
        head = place("head");
      head[1] += 0.06; // its joint is where the neck ends
      const next =
        stands_before(viewer, points, head, HEAD, before) ||
        stands_before(
          viewer,
          points,
          [head[0], head[1], head[2] - HAIR_BEHIND], // the docent looks along z
          HAIR,
          before,
        ) ||
        stands_before(viewer, points, place("spine_03"), CHEST, before);
      if (next === before) return;
      before = next;
      for (const { mesh, whole, arm } of parts) {
        mesh.visible = !before || !!arm;
        if (arm) mesh.geometry.setIndex(before ? arm : whole);
      }
      for (const ghost of ghosts) ghost.visible = before;
    },
    dispose() {
      for (const ghost of ghosts) {
        ghost.removeFromParent();
        ghost.geometry.dispose();
      }
      veil.dispose();
      depth.dispose();
      tone.dispose();
    },
  };
}
