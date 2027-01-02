import { create_drafts } from "./Drafts.js";
import { DIGITS, REST, is_shape, rounded } from "./HandPose.js";

/** Shapes of the hand, by name, on their way between the editor, this browser and the project (`Drafts.js`). */
const as_text = ({ wrist, arm, fingers, motion }) =>
  JSON.stringify([
    wrist,
    arm ?? [0, 0, 0],
    DIGITS.map((name) => fingers[name]),
    motion?.finger ?? null,
    motion
      ? motion.positions.map(({ at, wrist: w, arm, stop }) => [
          at,
          w,
          arm,
          !!stop,
        ])
      : [],
  ]);
const same = (a, b) => as_text(a) === as_text(b);
const only_shape = ({ wrist, arm, fingers, motion }) => ({
  wrist,
  ...(arm && { arm }),
  fingers,
  ...(motion && { motion }),
});

const HAND = {
  name: "hand",
  is: is_shape,
  is_blank: (shape) => same(shape, REST),
  only: only_shape,
  tidy: rounded,
  same,
};
export const create_hand_shapes = ({ drafts = {}, ...others }) =>
  create_drafts({
    kind: HAND,
    drafts: Object.fromEntries(
      Object.entries(drafts)
        // for some hours on December 31, 2026 an arm was two angles; the hand itself is worth keeping
        .map(([name, shape]) => {
          if (shape?.arm?.length !== 2) return [name, shape];
          const { arm: _, ...hand } = shape;
          return [name, hand];
        }),
    ),
    ...others,
  });
