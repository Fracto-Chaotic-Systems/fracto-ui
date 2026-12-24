import { ARKIT_BLENDSHAPES } from "@fracto/sdk/FractoExpressionCatalog.js";

// How rig controls are grouped for people: ARKit face shapes by region and by
// expression family, joints by body part. Pure data and lookups, no rendering.

const REGION_PREFIXES = [
  ["brows", /^brow/],
  ["eyes", /^eye/],
  ["cheeks", /^(cheek|nose)/],
  ["jaw", /^jaw/],
  ["mouth", /^mouth/],
  ["tongue", /^tongue/],
];
export const FACE_REGIONS = REGION_PREFIXES.map(([region]) => region);

/** `names` (ARKit face shapes) grouped by region, empty regions left out. */
export const face_regions = (names) =>
  REGION_PREFIXES.map(([region, pattern]) => ({
    region,
    names: names.filter((name) => pattern.test(name)),
  })).filter((group) => group.names.length);

// Families not listed (neutral, emotion, other) can move the whole face.
const FAMILY_SHAPES = {
  smile:
    /^(mouth(Smile|Dimple|Stretch|UpperUp|LowerDown|Press)|cheekSquint|eyeSquint|browInnerUp|jawOpen)/,
  viseme: /^(jaw|mouth|tongue|cheekPuff)/,
  blink: /^eye(Blink|Squint|Wide)/,
  eyes: /^eye/,
  brows: /^brow/,
  mouth: /^(jaw|mouth|tongue|cheekPuff)/,
};

/**
 * The face shapes to offer for an expression family, and the ones the recipe
 * uses from outside it (`extra`), which must stay visible to be adjusted.
 */
export function family_face_shapes(family, weights = {}) {
  const pattern = FAMILY_SHAPES[family];
  const names = pattern
    ? ARKIT_BLENDSHAPES.filter((name) => pattern.test(name))
    : [...ARKIT_BLENDSHAPES];
  return {
    names,
    extra: ARKIT_BLENDSHAPES.filter(
      (name) => weights[name] > 0 && !names.includes(name),
    ),
  };
}

// First match wins: clothing before sides, hands and feet before limbs.
const LEFT = /[._]?(l|left)$/i,
  RIGHT = /[._]?(r|right)$/i;
const PARTS = [
  ["clothing", /tunic|skirt|cloth|cape|sash/i],
  ["ears", /^ear/i],
  ["eyes", /^eye/i],
  ["head", /^(head|neck|jaw)/i],
  ["hand", /^(hand|index|middle|ring|pinky|little|thumb)/i, true],
  ["foot", /^(foot|ball|toe)/i, true],
  ["arm", /^(clavicle|shoulder|upperarm|lowerarm|forearm|arm)/i, true],
  ["leg", /^(thigh|calf|shin|leg)/i, true],
  ["body", /^(root|pelvis|hips|spine|chest)/i],
];
export const JOINT_PARTS = [
  "body",
  "head",
  "eyes",
  "ears",
  "arm_left",
  "hand_left",
  "arm_right",
  "hand_right",
  "leg_left",
  "foot_left",
  "leg_right",
  "foot_right",
  "clothing",
  "other",
];

/** The body part a joint belongs to, from its name; "other" when unknown. */
export function joint_part(name) {
  for (const [part, pattern, sided] of PARTS) {
    if (!pattern.test(name)) continue;
    if (!sided) return part;
    if (LEFT.test(name)) return `${part}_left`;
    if (RIGHT.test(name)) return `${part}_right`;
  }
  return "other";
}

/** Joint names grouped by body part, in `JOINT_PARTS` order. */
export const joint_parts = (names) =>
  JOINT_PARTS.map((part) => ({
    part,
    names: names.filter((name) => joint_part(name) === part),
  })).filter((group) => group.names.length);

/** `hairLeanLeft` and `upperarm_l` as words. */
export const rig_label = (name) =>
  name
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replaceAll("_", " ")
    .toLowerCase();
