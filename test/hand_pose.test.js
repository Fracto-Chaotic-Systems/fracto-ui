import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  DIGITS,
  REST,
  axes_of,
  depth_of,
  is_shape,
  lie_on,
  joint_angles,
  limits_of,
  place_finger,
  pose_hand,
  pull_to,
  reach,
  rounded,
  shape_of_known,
  slide_to,
  swap_arms,
  until_touch,
} from "../src/pages/games/pose/HandPose.js";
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

test("turning the forearm turns the hand, half of it already below the elbow", () => {
  const one = body(),
    turns = one.rest_turn.map((q) => [...q]);
  pose_hand(one, "r", { ...REST, wrist: [0, 0, 80] }, turns);
  const angle = (name) => {
    const j = one.joint[name],
      [, , , w] = multiply(inverse(one.rest_turn[j]), turns[j]);
    return (2 * Math.acos(Math.min(1, Math.abs(w))) * 180) / Math.PI;
  };
  close([angle("hand_r"), angle("lowerarm_twist_01_r")], [80, 40], 1e-6);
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
