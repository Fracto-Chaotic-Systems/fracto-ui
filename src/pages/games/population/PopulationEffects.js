/**
 * What the picture of the docents can be given besides the docents, for the tab "effects": to begin
 * with, light. Every effect is a slider with a name, its usual `value` and its range; a new
 * one needs an entry here, its text, and a line in the function that applies its group.
 *
 * `direction` turns as on the construction stage: 90° is from the viewer's side, 0° from the right.
 */
import * as THREE from "three";

const STRENGTH = { range: [0, 4], step: 0.1 };

export const EFFECT_GROUPS = [
  {
    title: "main_light",
    effects: [
      { name: "direction", value: 68, range: [0, 360], step: 1, suffix: "°" },
      { name: "height", value: 17, range: [-10, 90], step: 1, suffix: "°" },
      { name: "strength", value: 1.2, range: [0, 6], step: 0.1 },
      { name: "warmth", value: 40, range: [-100, 100], step: 5, suffix: "%" },
    ],
  },
  {
    title: "other_light",
    effects: [
      { name: "ambient", value: 2.6, ...STRENGTH },
      { name: "front", value: 0.9, ...STRENGTH },
      { name: "back", value: 0.7, ...STRENGTH },
      { name: "backdrop", value: 100, range: [0, 100], step: 5, suffix: "%" },
    ],
  },
  {
    title: "shadows",
    effects: [
      { name: "shadow", value: 100, range: [0, 200], step: 5, suffix: "%" },
      { name: "softness", value: 25, range: [0, 100], step: 5, suffix: "%" },
    ],
  },
];
const EFFECTS = EFFECT_GROUPS.flatMap(({ effects }) => effects);
const DISTANCE = 3.4; // metres from the docent to its main light

/** Only what is known, in range and not as usual: { name: value }. */
export const changed_effects = (values) =>
  Object.fromEntries(
    EFFECTS.filter(
      ({ name, value, range }) =>
        Number.isFinite(values?.[name]) &&
        values[name] !== value &&
        values[name] >= range[0] &&
        values[name] <= range[1],
    ).map(({ name }) => [name, values[name]]),
  );

/** A value for every effect. */
export const all_effects = (changed) => ({
  ...Object.fromEntries(EFFECTS.map(({ name, value }) => [name, value])),
  ...changed_effects(changed),
});

/** Where the main light stands, in metres, y up. */
export function light_place(direction, height) {
  const [around, up] = [direction, height].map((x) => (x * Math.PI) / 180);
  return [
    Math.cos(around) * Math.cos(up) * DISTANCE,
    Math.sin(up) * DISTANCE,
    Math.sin(around) * Math.cos(up) * DISTANCE,
  ];
}

const WHITE = new THREE.Color(0xffffff),
  WARM = new THREE.Color(0xffda97), // a flame's
  COOL = new THREE.Color(0x9fc2ff), // the moon's, as pictures have it
  BACKDROP = new THREE.Color(0xcfd6d8);

/** Sets the lamps, the backdrop and the shadows (`StageShadows.js`) of a scene. */
export function set_light({ key, fill, rim, sky, backdrop, shadows }, changed) {
  const now = all_effects(changed);
  key.position.set(...light_place(now.direction, now.height));
  key.intensity = now.strength;
  key.color
    .copy(WHITE)
    .lerp(now.warmth < 0 ? COOL : WARM, Math.abs(now.warmth) / 100);
  sky.intensity = now.ambient;
  fill.intensity = now.front;
  rim.intensity = now.back;
  // as the eye sees it, half is half as light
  backdrop.copy(BACKDROP).multiplyScalar((now.backdrop / 100) ** 2.2);
  shadows?.set_light(
    { sky, lamps: [key, fill, rim] },
    now.shadow / 100,
    now.softness / 100,
  );
}
