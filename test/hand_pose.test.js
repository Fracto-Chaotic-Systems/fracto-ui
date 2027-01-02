import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  DIGITS,
  DIRECTIONS,
  REST,
  WRIST_LIMITS,
  axes_of,
  bend_to,
  depth_of,
  is_shape,
  lie_on,
  joint_angles,
  limits_of,
  place_finger,
  pose_hand,
  pull_to,
  reach,
  reach_wrist,
  rounded,
  shape_of_known,
  slide_to,
  straight_up,
  swap_arms,
  until_touch,
  turn_wrist,
  wrist_axes,
  wrist_of,
  wrist_turn,
} from "../src/pages/games/pose/HandPose.js";
import {
  split_at_arm,
  stands_before,
} from "../src/pages/games/pose/DocentGhost.js";
import {
  SHAKE_SECONDS,
  add_position,
  motion_at,
  positions_of,
  remove_position,
  seconds_of,
  shake_at,
  with_position,
  with_step,
} from "../src/pages/games/pose/HandMotion.js";
import {
  ARM_LIMITS,
  centimetre_of,
  from_character,
  raise_to_sign,
  to_hand_from_shoulder,
} from "../src/pages/games/pose/SigningArm.js";
import { create_hand_shapes } from "../src/pages/games/pose/HandShapes.js";
import { serialize_persisted_object } from "../src/settings/AppSettingsPersistence.js";
import {
  begin,
  change,
  redo,
  settle,
  undo,
} from "../src/pages/games/pose/History.js";
import {
  chain,
  inverse,
  multiply,
  rotate,
} from "../src/pages/games/population/KitMovement.js";

const close = (a, b, by = 1e-6) =>
  a.forEach((x, k) => assert.ok(Math.abs(x - b[k]) < by, `${a} and ${b}`));
const about = (axis, degrees) => {
  const half = (degrees * Math.PI) / 360,
    l = Math.hypot(...axis);
  return [...axis.map((x) => (x / l) * Math.sin(half)), Math.cos(half)];
};

/** A hand with straight fingers, in its own axes; `axes`: how it lies in the body. */
function hand_with(axes, first = 0) {
  const at = {
    thumb: [0.02, 0.01, 0.03],
    index: [0.1, 0, 0.03],
    middle: [0.1, 0, 0.01],
    ring: [0.1, 0, -0.01],
    pinky: [0.1, 0, -0.03],
  };
  return {
    axes,
    palm: [],
    fingers: Object.fromEntries(
      DIGITS.map((name, i) => {
        const places = [0, 0.045, 0.075, 0.1].map((x) => [
          at[name][0] + x,
          at[name][1],
          at[name][2],
        ]);
        return [
          name,
          {
            places,
            joints: [0, 1, 2].map((k) => first + i * 3 + k),
            parts: [0.045, 0.03, 0.025].map((long) => ({
              long,
              way: [1, 0, 0],
              side: [0, 0, 1],
              wide: 0.009,
              thick: 0.009,
            })),
          },
        ];
      }),
    ),
  };
}
const RIGHT = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  hand = hand_with(RIGHT);

test("three angles are the turn of a joint, and come back from it", () => {
  const part = hand.fingers.index.parts[0];
  for (const angles of [
    [0, 0, 0],
    [70, 12, -5],
    [-20, -24, 30],
    [110, 0, 0],
  ]) {
    const name = "index",
      fingers = [angles, [0, 0, 0], [0, 0, 0]],
      { turns } = place_finger(hand, name, fingers);
    close(joint_angles(part, turns[0]), angles, 1e-6);
  }
  const tip = (angles) =>
    place_finger(hand, "index", [angles, [0, 0, 0], [0, 0, 0]]).points[3];
  assert.ok(tip([40, 0, 0])[1] > 0.05, "bent: toward the palm");
  assert.ok(tip([0, 20, 0])[2] > 0.05, "aside: toward the thumb");
});

test("a fingertip that is pulled comes under the pointer, within what joints can do", () => {
  const line = { from: [0.17, 0.06, 1], along: [0, 0, -1] },
    to = reach(hand, "index", REST.fingers.index, 3, line),
    { points } = place_finger(hand, "index", to);
  close(points[3].slice(0, 2), [0.17, 0.06], 2e-4);
  assert.ok(to[1][0] > 5 && to[2][0] > 3, "all its joints bend for it");
  // far outside: it stretches, no more
  const far = reach(hand, "index", REST.fingers.index, 3, {
    from: [0.1, 1, 1],
    along: [0, 0, -1],
  });
  far.forEach((angles, joint) =>
    angles.forEach((x, k) => {
      if (joint && k) return; // turned aside by the hinge
      const [least, most] = limits_of(hand, "index", joint)[k];
      assert.ok(x >= least - 1e-9 && x <= most + 1e-9);
    }),
  );
  // pulled at the middle joint, what comes after it goes along unbent
  const joint = reach(hand, "index", REST.fingers.index, 1, {
    from: [0.13, 0.03, 1],
    along: [0, 0, -1],
  });
  assert.deepEqual(joint.slice(1), REST.fingers.index.slice(1));
  assert.ok(joint[0][0] > 20);
});

test("a finger stops where it touches another, and slides along it", () => {
  const to = [
    [0, 24, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const ring = { ...REST.fingers, ring: to };
  assert.ok(depth_of(hand, "ring", ring) > 0.004);
  const stopped = until_touch(hand, "ring", REST.fingers, to);
  assert.ok(stopped[0][1] > 0 && stopped[0][1] < 10);
  assert.ok(depth_of(hand, "ring", { ...REST.fingers, ring: stopped }) < 1e-4);
  // bent as well, it goes on bending
  const both = slide_to(hand, "ring", REST.fingers, [
    [60, 24, 0],
    [0, 0, 0],
    [0, 0, 0],
  ]);
  assert.ok(both[0][0] > 55);
  assert.ok(depth_of(hand, "ring", { ...REST.fingers, ring: both }) < 1e-4);
  // what is in another already may come out
  assert.deepEqual(
    until_touch(hand, "ring", ring, REST.fingers.ring).map((j) =>
      j.map(Math.round),
    ),
    REST.fingers.ring.map((j) => [...j]),
  );
});

test("a finger goes past what lies on the way if there is room for it behind", () => {
  // the little finger to where, seen from above, the ring finger is
  const line = { from: [0.17, 1, -0.012], along: [0, -1, 0] },
    to = pull_to(hand, "pinky", REST.fingers, 3, line),
    now = { ...REST.fingers, pinky: to },
    { points } = place_finger(hand, "pinky", to);
  assert.ok(Math.hypot(points[3][0] - 0.17, points[3][2] + 0.012) < 0.002);
  assert.ok(depth_of(hand, "pinky", now) < 1e-4);
});

test("the thumb does not go through the palm", () => {
  const palm = [];
  for (let x = 0; x <= 0.1; x += 0.005)
    for (let z = -0.04; z <= 0.03; z += 0.005) palm.push([[x, 0.012, z], 0]);
  const flat = { ...hand, palm },
    across = (bend) => [
      [bend, -30, 0],
      [0, -60, 0],
      [0, 0, 0],
    ],
    deep = (bend) =>
      depth_of(flat, "thumb", { ...REST.fingers, thumb: across(bend) });
  assert.ok(deep(-20) > 0.005, "behind the palm");
  assert.equal(deep(35), 0, "in front of it");
});

test("a fingertip that has come close to something comes to lie on it", () => {
  const near = {
      ...REST.fingers,
      index: [
        [0, -1, 0],
        [0, 0, 0],
        [0, 0, 0],
      ],
    },
    gap = (index) => {
      const a = place_finger(hand, "index", index).points,
        b = place_finger(hand, "middle", REST.fingers.middle).points;
      return Math.hypot(...a[3].map((x, k) => x - b[3][k]));
    };
  const lying = lie_on(hand, "index", near);
  assert.ok(gap(lying) < gap(near.index) - 0.001);
  assert.ok(
    depth_of(hand, "index", { ...near, index: lying }) <=
      depth_of(hand, "index", near) + 1e-4,
  );
  assert.equal(lie_on(hand, "index", REST.fingers), REST.fingers.index);
});

test("a finger curves inward as it closes, and points straight up when it is straight", () => {
  const fist = [
      [43, 18.7, -13.1],
      [92.5, 32.2, -33.6],
      [52.1, 25.6, -12.7],
    ],
    open = [1, 2].reduce(
      (angles, joint) => bend_to(hand, "pinky", angles, joint, 0),
      fist,
    );
  open.slice(1).forEach((angles) => close(angles, [0, 0, 0], 1e-3));
  // closed again it curves as before, and more the more it closes
  const again = bend_to(hand, "pinky", open, 1, 92.5);
  close(again[1], fist[1], 0.5);
  const half = bend_to(hand, "pinky", open, 1, 45)[1][1];
  assert.ok(half > 10 && half < 32.2);
  // one that was bent without it stays as it was made
  const plain = [
    [40, 0, 0],
    [60, 0, 0],
    [20, 0, 0],
  ];
  assert.deepEqual(bend_to(hand, "pinky", plain, 1, 70)[1], [70, 0, 0]);
  // pulled up by its tip it loses what is left of the fist
  const left = [
      [-11.6, 1, -13.1],
      [-12.3, 32.2, -33.6],
      [0.2, 25.6, -12.7],
    ],
    tip = place_finger(hand, "pinky", left).points[3],
    pulled = reach(hand, "pinky", left, 3, {
      from: [tip[0] + 0.01, tip[1] - 0.005, 1],
      along: [0, 0, -1],
    });
  assert.ok(Math.abs(pulled[1][1]) < 6 && Math.abs(pulled[2][1]) < 6);
  const crooked = hand_with(RIGHT);
  crooked.fingers.pinky.parts.forEach((part, i) => {
    part.way = [0.9 - i * 0.1, 0.3, -0.25].map(
      (x, _, all) => x / Math.hypot(0.9 - i * 0.1, all[1], all[2]),
    );
    crooked.fingers.pinky.places[i + 1] = crooked.fingers.pinky.places[i].map(
      (x, k) => x + part.long * part.way[k],
    );
    const s = [0, 0, 1].map((x, k) => x - part.way[k] * part.way[2]);
    part.side = s.map((x) => x / Math.hypot(...s));
  });
  const { points } = place_finger(
    crooked,
    "pinky",
    straight_up(crooked, "pinky"),
  );
  close(points[3].slice(1), points[0].slice(1), 1e-6);
});

test("the rings turn a joint where it is, about its own axes", () => {
  const angles = [
      [50, 10, 0],
      [30, 0, 0],
      [0, 0, 0],
    ],
    { at, bend } = axes_of(hand, "index", angles, 1),
    more = angles.map((joint) => [...joint]);
  more[1][0] += 25;
  const before = place_finger(hand, "index", angles).points,
    after = place_finger(hand, "index", more).points;
  close(at, before[1]);
  const arm = before[3].map((x, k) => x - at[k]);
  close(
    rotate(about(bend, 25), arm).map((x, k) => x + at[k]),
    after[3],
  );
});

/** Two wrists with their hands, the left one the mirror image of the right one. */
function body() {
  const joint = {},
    parent = [],
    head = [],
    rest = [];
  const add = (name, up, at, turned = [0, 0, 0, 1]) => {
    joint[name] = head.length;
    parent.push(up);
    head.push(at);
    rest.push(turned);
    return head.length - 1;
  };
  const hands = {};
  for (const [side, x] of [
    ["r", -1],
    ["l", 1],
  ]) {
    let up = -1;
    [
      ["clavicle", 0.1],
      ["upperarm", 0.2],
      ["lowerarm", 0.4],
    ].forEach(([name, far], i) => {
      up = add(
        `${name}_${side}`,
        up,
        [x * far, 0, 0],
        about([i, x, 1], 20 * (i + 1)),
      );
    });
    add(`lowerarm_twist_01_${side}`, up, [x * 0.5, 0, 0]);
    const wrist = add(
        `hand_${side}`,
        up,
        [x * 0.6, 0, 0],
        about([1, x * 2, x], 35),
      ),
      // out along the arm, the palm down, the thumb ahead
      axes = [
        [x, 0, 0],
        [0, 0, -1],
        [0, -1, 0],
      ],
      own = hand_with(axes, head.length);
    hands[side] = own;
    for (const name of DIGITS) {
      let above = wrist;
      own.fingers[name].joints.forEach((_, i) => {
        const p = own.fingers[name].places[i];
        above = add(
          `${name}_0${i + 1}_${side}`,
          above,
          [0, 1, 2].map(
            (k) =>
              head[wrist][k] +
              axes.reduce((sum, axis, a) => sum + axis[k] * p[a], 0),
          ),
          about([i, 1, 2], 15 * (i + 1)),
        );
      });
    }
  }
  const rest_turn = rest.map((q, i) =>
      parent[i] < 0 ? q : multiply(inverse(rest[parent[i]]), q),
    ),
    rest_place = head.map((h, i) =>
      parent[i] < 0
        ? h
        : rotate(
            inverse(rest[parent[i]]),
            h.map((v, k) => v - head[parent[i]][k]),
          ),
    );
  return { joint, parent, head, rest, rest_turn, rest_place, hands };
}
const SHAPE = {
  wrist: [0, 0, 0],
  fingers: {
    ...REST.fingers,
    index: [
      [40, -8, 3],
      [70, 0, 0],
      [30, 0, 0],
    ],
    thumb: [
      [10, -30, 12],
      [5, -40, 0],
      [0, -20, 0],
    ],
  },
};

test("a shape is the same on a docent as in the editor, on both hands, and mirrored", () => {
  const one = body(),
    places = {};
  for (const side of ["r", "l"]) {
    const turns = one.rest_turn.map((q) => [...q]),
      own = one.hands[side],
      wrist = one.head[one.joint[`hand_${side}`]];
    pose_hand(one, side, SHAPE, turns);
    places[side] = DIGITS.flatMap((name) =>
      own.fingers[name].joints.map((joint, i) => {
        const at = chain(one, turns, one.rest_place, joint).p,
          here = own.axes.map((axis) =>
            axis.reduce((sum, a, k) => sum + a * (at[k] - wrist[k]), 0),
          );
        close(here, place_finger(own, name, SHAPE.fingers[name]).points[i]);
        return at;
      }),
    );
  }
  places.r.forEach(([x, y, z], i) => close([-x, y, z], places.l[i]));
});

test("a turn of the forearm is shared out from the elbow to the wrist, however it is said", () => {
  // a palm turned to the signer may be kept as 190 degrees or as -170: nowhere may the skin be wrung by more than half of it
  for (const side of ["r", "l"])
    for (const [said, real] of [
      [80, 80],
      [190, 190],
      [-170, 190],
      [-40, -40],
    ]) {
      const one = body(),
        turns = one.rest_turn.map((q) => [...q]);
      pose_hand(one, side, { ...REST, wrist: [0, 0, said] }, turns);
      const angle = (name) => {
        const j = one.joint[`${name}_${side}`],
          [, , , w] = multiply(inverse(one.rest_turn[j]), turns[j]);
        return (2 * Math.acos(Math.min(1, Math.abs(w))) * 180) / Math.PI;
      };
      close(
        [angle("lowerarm"), angle("lowerarm_twist_01"), angle("hand")],
        [0.5, 0.25, 0.5].map((share) => Math.abs(real) * share),
        1e-5,
      );
    }
});

test("arms change places as in a mirror, and back", () => {
  const one = body(),
    turns = one.rest_turn.map((q) => [...q]);
  turns[one.joint.upperarm_r] = multiply(
    turns[one.joint.upperarm_r],
    about([1, 2, 0.5], 40),
  );
  const at = (now, side) =>
      chain(one, now, one.rest_place, one.joint[`hand_${side}`]).p,
    was = [at(turns, "r"), at(turns, "l")],
    now = turns.map((q) => [...q]);
  swap_arms(one, now);
  close(at(now, "l"), [-was[0][0], was[0][1], was[0][2]]);
  close(at(now, "r"), [-was[1][0], was[1][1], was[1][2]]);
  swap_arms(one, now);
  close(at(now, "r"), was[0]);
});

test("a hand pulled at a knuckle bends at the wrist, and its rings turn it about its own axes", () => {
  const knuckle = [0.1, 0, 0.01],
    to = rotate(wrist_turn([50, -20, 30]), knuckle),
    line = { from: [to[0], to[1], 1], along: [0, 0, -1] },
    wrist = reach_wrist([0, 0, 30], knuckle, line);
  close(rotate(wrist_turn(wrist), knuckle).slice(0, 2), to.slice(0, 2), 2e-4);
  assert.equal(wrist[2], 30, "pulling does not turn the forearm");
  wrist.forEach((x, k) =>
    assert.ok(x >= WRIST_LIMITS[k][0] && x <= WRIST_LIMITS[k][1]),
  );
  for (const at of [
    [40, 15, 70],
    [90, 0, 50],
    [88, 2, 0],
  ]) {
    // square to one another, so no ring does what another one does
    const axes = wrist_axes(at);
    for (const [i, k] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ])
      assert.ok(
        Math.abs(axes[i].reduce((sum, x, n) => sum + x * axes[k][n], 0)) < 1e-9,
      );
    for (const k of [0, 1, 2])
      close(
        rotate(about(axes[k], -8), rotate(wrist_turn(at), knuckle)),
        rotate(wrist_turn(turn_wrist(at, k, -8)), knuckle),
        1e-6,
      );
    close(wrist_of(wrist_turn(at), at[2]), at, 1e-6);
  }
  // bent far down, the middle ring rolls the hand about its fingers
  const down = [90, 0, 0],
    rolled = wrist_turn(turn_wrist(down, 1, 20));
  close(rotate(rolled, [1, 0, 0]), rotate(wrist_turn(down), [1, 0, 0]), 1e-6);
  // farther than a wrist goes it does not go
  assert.equal(turn_wrist(down, 0, 40)[0], WRIST_LIMITS[0][1]);
  assert.equal(turn_wrist([0, 0, 170], 2, 40)[2], 180);
});

test("the hand is moved in centimetres, and never farther than the arm reaches", () => {
  const one = body();
  for (const side of ["r", "l"]) {
    const way = (arm) =>
        from_character(side, to_hand_from_shoulder(one, side, arm)),
      by = way([3, -2, 4]).map((x, k) => x - way([0, 0, 0])[k]),
      size = centimetre_of(one, side);
    close(by, [3 * size, -2 * size, 4 * size]);
    const far = ARM_LIMITS.map(([, most]) => most);
    assert.ok(Math.hypot(...way(far)) < 36.1 * size);
  }
});

test("where the hands of letters point", () => {
  const points = (name) =>
      rotate(wrist_turn(DIRECTIONS[name].wrist), [1, 0, 0]),
    palm = (name) => rotate(wrist_turn(DIRECTIONS[name].wrist), [0, 1, 0]);
  close(palm("reader"), [0, 1, 0]);
  close(palm("profile"), [0, 0, 1]);
  assert.ok(points("across")[2] > 0.95, "sideways, across the signer");
  assert.ok(points("down")[1] > 0.95, "level, to the reader");
});

const place = (at, wrist, stop = false) => ({
  at,
  wrist,
  arm: [0, 0, 0],
  stop,
});
const MOVES = {
  ...REST,
  motion: {
    finger: "index",
    positions: [
      place(0.3, [20, 0, 0]),
      place(0.6, [40, 0, 0], true),
      place(1, [40, 20, 0], true),
    ],
  },
};

test("a letter that moves goes through its positions and rests where it stops", () => {
  const bend = (t) => motion_at(MOVES, t).wrist[0],
    speed = (t) => Math.abs(bend(t + 1e-4) - bend(t - 1e-4)) / 2e-4;
  assert.equal(seconds_of(MOVES), 1);
  assert.deepEqual(motion_at(MOVES, -1).wrist, [0, 0, 0]);
  close(motion_at(MOVES, 0.6).wrist, [40, 0, 0]);
  close(motion_at(MOVES, 2).wrist, [40, 20, 0]);
  assert.ok(speed(0.6) < 0.5, "at rest");
  assert.ok(speed(0.3) > 50, "and on its way through the other");
  // no jump anywhere
  for (let t = 0; t < 1; t += 0.005)
    assert.ok(Math.abs(bend(t + 0.005) - bend(t)) < 1.5);
  assert.deepEqual(motion_at(REST, 1), { wrist: REST.wrist, arm: [0, 0, 0] });
});

test("a double letter is shaken ahead and comes back", () => {
  const ahead = (t) => shake_at(REST, t).arm[2];
  assert.equal(ahead(0), 0);
  assert.ok(ahead(0.12) > 3);
  assert.ok(Math.abs(ahead(SHAKE_SECONDS)) < 1e-9);
});

test("a still letter can have its hand in another place", () => {
  const lifted = with_position(REST, 0, { arm: [2, 5, -3] });
  assert.deepEqual(positions_of(lifted)[0].arm, [2, 5, -3]);
  assert.deepEqual(rounded(lifted).arm, [2, 5, -3]);
  assert.ok(is_shape(rounded(lifted)));
  // as usual is not kept
  assert.equal(rounded(with_position(REST, 0, {})).arm, undefined);
  assert.equal(is_shape({ ...REST, arm: [1] }), false);
  assert.equal(shake_at(lifted, 0).arm[1], 5);
});

test("positions are added, changed, timed and removed", () => {
  const more = add_position(MOVES, 1);
  assert.deepEqual(
    positions_of(more).map(({ at }) => Math.round(at * 100) / 100),
    [0, 0.3, 0.45, 0.6, 1],
  );
  close(positions_of(more)[2].wrist, motion_at(MOVES, 0.45).wrist);
  const later = with_step(MOVES, 2, 0.5);
  close(
    positions_of(later).map(({ at }) => at),
    [0, 0.3, 0.8, 1.2],
  );
  assert.deepEqual(
    with_position(MOVES, 0, { wrist: [1, 2, 3] }).wrist,
    [1, 2, 3],
  );
  assert.deepEqual(
    with_position(MOVES, 2, { wrist: [1, 2, 3] }).motion.positions[1].wrist,
    [1, 2, 3],
  );
  let still = MOVES;
  for (let i = 0; i < 3; i++) still = remove_position(still, 1);
  assert.equal(still.motion, undefined);
  const one = add_position(still, 0);
  assert.equal(one.motion.positions[0].stop, true);
  assert.ok(is_shape(rounded(more)));
  assert.equal(
    is_shape({ ...MOVES, motion: { finger: "index", positions: [] } }),
    false,
  );
});

test("the hand that signs is upright in front of the shoulder however the forearm leans", () => {
  // `body()` lies otherwise: here its axes are those of a character, z up and -y ahead
  for (const side of ["r", "l"])
    for (const arm of [undefined, [0, 8, 0], [-4, -6, 5]]) {
      const one = body(),
        turns = one.rest_turn.map((q) => [...q]),
        lean = raise_to_sign(one, side, { turns, places: one.rest_place }, arm),
        at = (name) =>
          chain(one, turns, one.rest_place, one.joint[`${name}_${side}`]),
        axes = (name) => {
          const turned = multiply(
            at(name).q,
            inverse(one.rest[one.joint[`${name}_${side}`]]),
          );
          return one.hands[side].axes.map((axis) => rotate(turned, axis));
        };
      close(
        at("hand").p.map((x, k) => x - at("upperarm").p[k]),
        to_hand_from_shoulder(one, side, arm),
      );
      assert.ok(at("lowerarm").p[2] < at("hand").p[2], "the elbow is below");
      close(axes("hand")[0], [0, 0, 1], 1e-6);
      close(axes("hand")[1], [0, -1, 0], 1e-6);
      // and the lean is that of the forearm, in the axes of the upright hand
      const way = at("hand").p.map((x, k) => x - at("lowerarm").p[k]),
        long = Math.hypot(...way),
        said = rotate(lean, [1, 0, 0]);
      close(
        [0, 1, 2].map((k) =>
          axes("hand").reduce((sum, axis, i) => sum + axis[k] * said[i], 0),
        ),
        way.map((x) => x / long),
        1e-6,
      );
    }
});

test("the docent becomes a silhouette where it would stand before the hand", () => {
  const points = [
      [-0.25, 1.05, 0.11],
      [-0.25, 1.22, 0.11],
    ],
    head = [0, 1.2, 0.06],
    from = (x, y, z, before) =>
      stands_before([x, y, z], points, head, 0.14, before);
  assert.equal(from(-0.25, 1.15, 0.9), false, "the reader sees all of it");
  assert.equal(from(0.05, 1.15, 0.9), false, "though the head is beside it");
  assert.equal(from(-1, 1.15, 0.5), false, "and who stands beside the hand");
  assert.equal(from(0.25, 1.2, -0.2), true, "from behind it is in the way");
  assert.equal(from(0.6, 1.2, 0.1), true, "and from the side of the head");
  assert.equal(from(0.05, 1.2, 0.2), true, "nobody looks out of the head");
  assert.equal(
    stands_before([0, 1, 1], [[0, 1, 0.2]], [0, 1, 0], 0.15),
    false,
    "a hand held before the chest hides the chest, not the other way round",
  );
});

test("every triangle belongs to the arm or to the rest, whole", () => {
  // points 0 to 2 follow bone 1, the arm; 3 follows bone 0 more
  const joints = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    weights = [1, 0, 0, 0, 1, 0, 0, 0, 0.6, 0.4, 0, 0, 0.4, 0.6, 0, 0],
    is_arm = (joint) => joint === 1;
  assert.deepEqual(split_at_arm([0, 1, 2, 1, 2, 3], joints, weights, is_arm), {
    arm: [0, 1, 2],
    rest: [1, 2, 3],
  });
  assert.equal(split_at_arm([1, 2, 3], joints, weights, is_arm).arm, null);
});

test("a known shape is read as angles, and what is kept is checked", () => {
  const { joints } = hand.fingers.middle,
    shape = shape_of_known(hand, [[joints[1], about([0, 0, 1], 65)]]);
  close(shape.fingers.middle[1], [65, 0, 0]);
  close(shape.fingers.index.flat(), Array(9).fill(0));
  const kept = JSON.parse(JSON.stringify(rounded(SHAPE)));
  assert.ok(is_shape(kept));
  for (const wrong of [
    null,
    {},
    { ...kept, wrist: [0, 0] },
    { ...kept, fingers: { ...kept.fingers, thumb: [[0, 0, null]] } },
  ])
    assert.equal(is_shape(wrong), false);
});

/** A project with one saved shape at most, and a clock that is turned by hand. */
function project(shapes = {}) {
  let count = 0;
  const due = [],
    kept = [],
    server = { shapes: { ...shapes }, off: false };
  const open = (drafts) =>
    create_hand_shapes({
      drafts,
      keep: (all) => kept.push(structuredClone(all)),
      load: async () => {
        if (server.off) throw new Error("population_failed");
        return structuredClone({ shapes: server.shapes });
      },
      save: async (name, { revision, shape }) => {
        if (server.off) throw new Error("population_failed");
        if (revision !== (server.shapes[name]?.revision ?? "none"))
          throw new Error("file_conflict");
        if (shape) server.shapes[name] = { ...shape, revision: `r${++count}` };
        else delete server.shapes[name];
        return structuredClone({ name, hand: server.shapes[name] ?? null });
      },
      later: (run) => due.push(run) - 1,
      never: (i) => delete due[i],
    });
  const pass = async () => {
    for (const run of due.splice(0)) await run?.();
  };
  return { server, kept, open, pass };
}
const bent = (degrees) =>
  rounded({
    ...REST,
    fingers: {
      ...REST.fingers,
      index: [[degrees, 0, 0], ...REST.fingers.index.slice(1)],
    },
  });

test("a change is kept in the browser at once and then saved to the project", async () => {
  const { server, kept, open, pass } = project(),
    store = open({ M: bent(5) }); // from before there was a project to save to
  await store.start();
  assert.deepEqual(server.shapes.M.fingers, bent(5).fingers);
  store.change("M", bent(40));
  assert.equal(store.state().status, "saving");
  assert.deepEqual(kept.at(-1).M.fingers, bent(40).fingers);
  await pass();
  assert.equal(store.state().status, "saved");
  assert.deepEqual(kept.at(-1), {});
  assert.deepEqual(server.shapes.M.fingers, bent(40).fingers);
  // back at rest it is no letter any more
  store.change("M", REST);
  await pass();
  assert.deepEqual(server.shapes, {});
  assert.deepEqual(store.state().shapes, {});
});

test("without the service nothing is lost, and it is tried again", async (t) => {
  t.mock.method(console, "warn", () => {});
  const { server, kept, open, pass } = project();
  server.off = true;
  const store = open({});
  await store.start();
  store.change("A", bent(20));
  await pass();
  assert.equal(store.state().status, "not_saved");
  assert.ok(kept.at(-1).A);
  server.off = false;
  await pass();
  assert.equal(store.state().status, "saved");
  assert.deepEqual(server.shapes.A.fingers, bent(20).fingers);
});

test("what another window has saved is not written over unasked", async () => {
  for (const own of [true, false]) {
    const { server, open, pass } = project({
        A: { ...bent(1), revision: "x" },
      }),
      store = open({});
    await store.start();
    server.shapes.A = { ...bent(2), revision: "y" };
    store.change("A", bent(3));
    await pass();
    assert.deepEqual(store.state().clash, ["A"]);
    assert.deepEqual(server.shapes.A.fingers, bent(2).fingers);
    assert.deepEqual(store.shape("A").fingers, bent(3).fingers);
    store.settle("A", own);
    await pass();
    assert.deepEqual(server.shapes.A.fingers, bent(own ? 3 : 2).fingers);
    assert.deepEqual(store.shape("A").fingers, bent(own ? 3 : 2).fingers);
    assert.deepEqual(store.state().clash, []);
  }
});

test("a letter keeps its movement in the project", async () => {
  const { server, open, pass } = project(),
    store = open({});
  await store.start();
  store.change("J", MOVES);
  await pass();
  assert.deepEqual(server.shapes.J.motion, rounded(MOVES).motion);
  // only its time is another one: that is a change too
  store.change("J", with_step(MOVES, 1, 0.4));
  await pass();
  assert.equal(server.shapes.J.motion.positions[0].at, 0.4);
});

test("an arm from before, in two angles, does not cost the letter", () => {
  const { open } = project(),
    store = open({ G: { ...bent(30), arm: [-15, 16] } });
  assert.deepEqual(store.shape("G").fingers, bent(30).fingers);
  assert.equal(store.shape("G").arm, undefined);
});

test("the whole alphabet fits into what the browser keeps", () => {
  const source = readFileSync(
      new URL("../src/settings/GamesSettings.jsx", import.meta.url),
      "utf8",
    ),
    [, most] =
      /\[KEY_GAMES_HAND_DRAFTS\]: \{[\s\S]*?max_persist_length: (\d+)/.exec(
        source,
      );
  const long = [-100.1, -100.1, -100.1],
    shape = {
      base: "0123456789abcdef",
      wrist: long,
      fingers: Object.fromEntries(
        DIGITS.map((name) => [name, [long, long, long]]),
      ),
    },
    all = Object.fromEntries(
      [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((letter) => [letter, shape]),
    ),
    kept = serialize_persisted_object(
      { max_persist_length: Number(most) },
      all,
    );
  assert.deepEqual(JSON.parse(kept), all);
});

test("a drag is one step to undo", () => {
  let all = begin("a");
  for (const on_the_way of ["b", "c"]) all = change(all, on_the_way, true);
  all = settle({ ...all, now: "d" }, "a");
  assert.deepEqual(all, { past: ["a"], now: "d", next: [] });
  all = change(all, "e");
  all = undo(undo(all));
  assert.equal(all.now, "a");
  assert.equal(undo(all).now, "a");
  assert.equal(redo(redo(all)).now, "e");
  assert.deepEqual(change(undo(redo(all)), "f").next, []);
});
