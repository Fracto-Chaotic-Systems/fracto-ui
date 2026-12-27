/**
 * Room between the nose and the upper lip. The genes can bring the two so close that there is hardly
 * any lip left above the mouth; then the lower part of the nose goes up a little, and the skin
 * between them stretches. The mouth stays where it is, with its teeth and its movements.
 * Lengths are those of the kit's own face, in metres, x to the docent's left, z up.
 */
import { smooth } from "./KitMath.js";

const { abs, min } = Math;

// in the middle of the kit's face: the underside of the nose, and the edge of the upper lip
const UNDER = { z: [1.088, 1.1005], y: -0.189 };
const LIP = { z: [1.0745, 1.077], y: -0.185 };
const LEAST = 0.0113; // room that the closest of them get
const CLOSE = 0.0075; // and what they had
const ENOUGH = 0.013; // from here on nothing changes

const known = new WeakMap();

/** Once per kit: where to measure, and how much each vertex goes along with the nose. */
function nose_of(part) {
  if (known.has(part)) return known.get(part);
  const { position, count } = part,
    under = [],
    lip = [],
    along = [];
  for (let i = 0; i < count; i++) {
    const [x, y, z] = position.subarray(i * 3, i * 3 + 3);
    if (abs(x) < 0.0005)
      for (const [place, list] of [
        [UNDER, under],
        [LIP, lip],
      ])
        if (y < place.y && z > place.z[0] && z < place.z[1]) list.push(i);
    const much =
      smooth(1.077, 1.0885, z) *
      (1 - smooth(1.104, 1.142, z)) *
      (1 - smooth(0.02, 0.046, abs(x))) *
      (1 - smooth(-0.155, -0.13, y));
    if (much > 0) along.push([i, much]);
  }
  const made = under.length && lip.length ? { under, lip, along } : null;
  known.set(part, made);
  return made;
}

/** How far the underside of the nose is above the upper lip; null for a kit without a face. */
export function lip_room(part, body) {
  const nose = nose_of(part);
  if (!nose) return null;
  const low = (list) => min(...list.map((i) => body[i * 3 + 2]));
  return low(nose.under) - low(nose.lip);
}

/** Gives the lip its room. Changes `body`, the skin as the genes have shaped it, not scaled yet. */
export function free_lip(kit, body) {
  const part = kit.parts.body,
    room = lip_room(part, body);
  if (room === null || room >= ENOUGH) return;
  // the closer they were, the closer they still are
  const wanted =
      ENOUGH - ((ENOUGH - room) * (ENOUGH - LEAST)) / (ENOUGH - CLOSE),
    up = wanted - room;
  for (const [i, much] of nose_of(part).along) body[i * 3 + 2] += up * much;
}
