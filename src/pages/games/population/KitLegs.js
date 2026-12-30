/**
 * The skin goes on for some way inside the legs of the pants: how long those are is a gene, and
 * the shortest must not end above it. On a docent with long ones that hidden skin reaches up to
 * the calf, which comes through the cloth as soon as a knee bends. So above each docent's own hem
 * the skin narrows towards the bone; from below one still looks up at a leg.
 */
import { smooth } from "./KitMath.js";

const FROM = 0.01, // from so far above the hem, in the kit's metres,
  UNTIL = 0.045, // to so far above it
  LEFT = 0.45; // the leg narrows to this part of its width
const LEG = 0.45; // below this height at rest there is nothing but legs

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

/** Changes the skin in `parts` (positions of one individual, before it is scaled). */
export function tuck_legs(kit, parts, joints) {
  const { body, capri } = parts;
  if (!body || !capri) return;
  const rest = kit.parts.body.position;
  for (const side of ["l", "r"]) {
    const middle = middle_of(kit, joints, side);
    if (!middle) continue;
    const j = kit.joint[`calf_${side}`],
      way = Math.sign(joints[j * 3]);
    let hem = Infinity;
    for (let i = 0; i < capri.length; i += 3)
      if (capri[i] * way > 0) hem = Math.min(hem, capri[i + 2]);
    for (let i = 0; i < body.length; i += 3) {
      if (rest[i + 2] > LEG || rest[i] * way <= 0) continue;
      const by = smooth(hem + FROM, hem + UNTIL, body[i + 2]);
      if (!by) continue;
      const [x, y] = middle(body[i + 2]),
        keep = 1 - (1 - LEFT) * by;
      body[i] = x + (body[i] - x) * keep;
      body[i + 1] = y + (body[i + 1] - y) * keep;
    }
  }
}
