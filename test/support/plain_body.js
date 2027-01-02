const NONE = [0, 0, 0, 1];
/** A plain docent in the axes of a character: z up, -y ahead, its right side at -x; every joint without a turn of its own. */
export function plain_body(size = 1) {
  const names = [],
    joint = {},
    parent = [],
    head = [];
  const add = (name, up, at) => {
    joint[name] = names.push(name) - 1;
    parent.push(up === null ? -1 : joint[up]);
    head.push(at.map((x) => x * size));
  };
  add("Root", null, [0, 0, 0]);
  add("pelvis", "Root", [0, 0, 0.6]);
  add("spine_01", "pelvis", [0, 0, 0.66]);
  add("spine_02", "spine_01", [0, 0, 0.72]);
  add("spine_03", "spine_02", [0, 0, 0.78]);
  add("neck_01", "spine_03", [0, 0, 0.94]);
  add("head", "neck_01", [0, 0, 1]);
  add("eye_l", "head", [0.03, -0.1, 1.1]);
  const hands = {};
  for (const [side, x] of [
    ["r", -1],
    ["l", 1],
  ]) {
    add(`clavicle_${side}`, "spine_03", [0.02 * x, 0, 0.9]);
    add(`upperarm_${side}`, `clavicle_${side}`, [0.12 * x, 0, 0.88]);
    add(`lowerarm_${side}`, `upperarm_${side}`, [0.3 * x, 0, 0.88]);
    add(`hand_${side}`, `lowerarm_${side}`, [0.481 * x, 0, 0.88]);
    const fingers = {};
    ["thumb", "index", "middle", "ring", "pinky"].forEach((name) => {
      const joints = [1, 2, 3].map((i) => {
        add(
          `${name}_0${i}_${side}`,
          i === 1 ? `hand_${side}` : `${name}_0${i - 1}_${side}`,
          [(0.5 + 0.03 * i) * x, 0, 0.88],
        );
        return joint[`${name}_0${i}_${side}`];
      });
      fingers[name] = {
        joints,
        places: [0.1, 0.13, 0.16, 0.19].map((along) => [along, 0, 0]),
        parts: joints.map(() => ({
          long: 0.03,
          way: [1, 0, 0],
          side: [0, 0, 1],
          wide: 0.009,
          thick: 0.009,
        })),
      };
    });
    // along the hand, where the palm faces, to the thumb
    hands[side] = {
      axes: [
        [x, 0, 0],
        [0, 0, -1],
        [0, -1, 0],
      ],
      palm: [],
      fingers,
    };
  }
  const rest = head.map(() => NONE);
  return {
    joint,
    parent,
    head,
    rest,
    rest_turn: rest,
    rest_place: head.map((p, i) =>
      parent[i] < 0 ? p : p.map((v, k) => v - head[parent[i]][k]),
    ),
    hands,
  };
}
