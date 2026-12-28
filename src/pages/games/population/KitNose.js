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
const LEAST = 0.0145; // room that the closest of them get
const CLOSE = 0.0075; // and what they had
const ENOUGH = 0.0165; // from here on nothing changes

const KEEPS = 0.86; // of that room is left in a smile
const NOSE = 0.4; // so much of what lacks then the nose gives, the lip the rest

const known = new WeakMap();

/** Once per kit: where to measure, and how much each vertex goes along with the nose. */
function nose_of(part) {
  if (known.has(part)) return known.get(part);
  const { position, count } = part,
    under = [],
    lip = [],
    along = [],
    above = [];
  for (let i = 0; i < count; i++) {
    const [x, y, z] = position.subarray(i * 3, i * 3 + 3);
    if (abs(x) < 0.0005)
      for (const [place, list] of [
        [UNDER, under],
        [LIP, lip],
      ])
        if (y < place.y && z > place.z[0] && z < place.z[1]) list.push(i);
    // the upper lip and what is above it, up to the nose; not the corners of the mouth
    const down =
      smooth(1.056, 1.0635, z) *
      (1 - smooth(1.077, 1.0885, z)) *
      (1 - smooth(0.008, 0.032, abs(x))) *
      (1 - smooth(-0.165, -0.14, y));
    if (down > 0) above.push([i, down]);
    const much =
      smooth(1.077, 1.0885, z) *
      (1 - smooth(1.104, 1.142, z)) *
      (1 - smooth(0.02, 0.046, abs(x))) *
      (1 - smooth(-0.155, -0.13, y));
    if (much > 0) along.push([i, much]);
  }
  const made = under.length && lip.length ? { under, lip, along, above } : null;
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

/** The same in a smile, that lifts the lip toward the nose. Changes `moved`; `body`: at rest. */
export function keep_room(part, body, moved) {
  const rest = lip_room(part, body);
  if (rest === null) return;
  const lacks = rest * KEEPS - lip_room(part, moved);
  if (lacks <= 0) return;
  const { along, above } = nose_of(part);
  for (const [i, much] of along) moved[i * 3 + 2] += lacks * NOSE * much;
  for (const [i, much] of above) moved[i * 3 + 2] -= lacks * (1 - NOSE) * much;
}
