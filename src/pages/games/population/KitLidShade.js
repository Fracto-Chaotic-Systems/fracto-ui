/**
 * The shade the lids throw on the eye. It lies right under the edge of the lid wherever that is:
 * the edge is read off the skin as it is drawn at the moment, blinks, squints and all, and put
 * into the eye's own terms, so that it also stays with the lid when the eye turns under it.
 */
import { inverse, multiply, rotate } from "./KitMovement.js";

export const STEPS = 17; // places from the inner to the outer end of an eye
export const REACH = 2.4; // how far these go to each side, in halves of an iris

/** Heights of a line at even steps from -REACH to REACH; beyond its ends it stays level. */
export function heights(points, out, first) {
  const line = [...points].sort((a, b) => a[0] - b[0]);
  let k = 0;
  for (let step = 0; step < STEPS; step++) {
    const x = REACH * ((2 * step) / (STEPS - 1) - 1);
    while (k < line.length - 2 && line[k + 1][0] < x) k++;
    const [a, b] = [line[k], line[k + 1]],
      t = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0] || 1)));
    out[first + step] = a[1] + (b[1] - a[1]) * t;
  }
}

/**
 * Follows the lids of one docent. `skin`: its mesh, whose first vertices are those of `source`;
 * `frames`, `place`: the eyes as `iris_places` sees them. Returns `follow(placed)`, to be
 * called after the face is set, and the heights it writes: left eye first.
 */
export function lid_shade(kit, body, skin, source, { frames, centres, place }) {
  const lines = kit.lash_lines,
    upper = new Float32Array(STEPS * 2).fill(9),
    lower = new Float32Array(STEPS * 2).fill(-9);
  if (!lines || frames.length < 2) return { upper, lower, follow() {} };
  const at = new Map();
  source.forEach((s, i) => at.has(s) || at.set(s, i));
  const rest = skin.geometry.attributes.position.array,
    moves = skin.geometry.morphAttributes.position ?? [],
    head = kit.joint.head;
  const lids = ["l", "r"].flatMap((side, eye) =>
    [
      [`upper_${side}`, upper],
      [`lower_${side}`, lower],
    ].map(([name, out]) => ({
      eye,
      out,
      joint: kit.joint[`eye_${side}`],
      line: lines[name].filter((v) => at.has(v)).map((v) => at.get(v) * 3),
    })),
  );
  // most shapes of a face leave the lids alone
  const stirs = moves.map(({ array }) =>
    lids.some(({ line }) =>
      line.some((k) => Math.hypot(array[k], array[k + 1], array[k + 2]) > 1e-6),
    ),
  );
  const follow = ({ q }) => {
    const turn = (j) => multiply(q[j], inverse(body.rest[j]));
    const back_from_head = inverse(turn(head)),
      active = moves.flatMap(({ array }, m) => {
        const by = skin.morphTargetInfluences[m];
        return stirs[m] && Math.abs(by) > 1e-4 ? [[array, by]] : [];
      });
    for (const { eye, out, joint, line } of lids) {
      // the eye's turn in the head, undone
      const undo = inverse(multiply(back_from_head, turn(joint))),
        centre = centres[eye];
      const points = line.map((k) => {
        const v = [0, 1, 2].map((c) => {
          let x = rest[k + c] - centre[c];
          for (const [array, by] of active) x += array[k + c] * by;
          return x;
        });
        return place(rotate(undo, v), eye);
      });
      if (points.length > 1) heights(points, out, eye * STEPS);
    }
  };
  return { upper, lower, follow };
}
