/**
 * The hands of the docents. All have the same hand, laid out in the kit (`hands`): its shape, where its joints are
 * and how its skin follows them come from a measured model (MHR), on the kit's own skin, with its nails. It is set on
 * each docent's wrist in that docent's size; the lengths of the fingers to one another stay, whatever the genes say,
 * for only so do fingers meet exactly: the fist, or thumb and index finger. `shapes` of the kit are such hands, worked
 * out beforehand by touch; the rule `hand` (KitMovement.js) takes them by name.
 *
 * A hand is a little broader or slimmer by the genes `masc`, `fem` and `muscle`.
 */
import { inverse, multiply } from "./KitMovement.js";

const KNUCKLES = ["index_01", "middle_01", "ring_01", "pinky_01"];
const { hypot, max, min } = Math;

/** 0: the kit's hand; 1: as broad as they get; less than nothing: slimmer. */
export function breadth(genome) {
  const of = (name, middle) => (genome[name] ?? middle) - middle;
  return max(
    -0.6,
    min(1, of("masc", 0.45) - of("fem", 0.45) + 1.5 * of("muscle", 0.8)),
  );
}

/** Sets the kit's hands on the wrists of one individual. Changes `skin` and `joints` (before they are scaled). */
export function set_hands(kit, skin, joints, genome) {
  if (!kit.hands) return;
  const broad = breadth(genome);
  for (const [side, hand] of Object.entries(kit.hands.sides)) {
    const at = (name) => kit.joint[`${name}_${side}`] * 3,
      wrist = at("hand"),
      from = [joints[wrist], joints[wrist + 1], joints[wrist + 2]];
    let own = 0,
      first = 0;
    for (const name of KNUCKLES) {
      const j = at(name);
      own += hypot(...from.map((x, c) => joints[j + c] - x));
      first += hypot(...hand.joints[name]);
    }
    const size = own / first;
    hand.points.forEach((v, i) => {
      const much = hand.much[i] / 255;
      for (let c = 0; c < 3; c++) {
        const k = i * 3 + c,
          to = from[c] + size * (hand.place[k] + broad * hand.broad[k]);
        skin[v * 3 + c] += (to - skin[v * 3 + c]) * much;
      }
    });
    for (const [name, place] of Object.entries(hand.joints))
      for (let c = 0; c < 3; c++)
        joints[at(name) + c] = from[c] + size * place[c];
  }
}

/** How each joint of one hand turns, from the one above it, for a hand of the kit: [[joint, turn]]. */
export function known_shape(kit, name, side) {
  const shape = kit.hands?.shapes[name]?.[side];
  if (!shape) return null;
  return Object.entries(shape).map(([part, turn]) => {
    const [finger, n] = part.split("_0"),
      above = n > 1 ? shape[`${finger}_0${n - 1}`] : null;
    return [
      kit.joint[`${part}_${side}`],
      above ? multiply(inverse(above), turn) : turn,
    ];
  });
}
