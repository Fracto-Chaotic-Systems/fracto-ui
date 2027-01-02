import assert from "node:assert/strict";
import test from "node:test";
import { REST } from "../src/pages/games/pose/HandPose.js";
import {
  BLANK_POSE,
  HOLD,
  LEAD,
  WAYS,
  add_sign_position,
  prepare_sign,
  pulled,
  remove_sign_position,
  spots_of,
  with_hand,
  with_left,
  with_movement,
  with_turned,
  ways_of,
  with_sign_step,
  wrist_for,
} from "../src/pages/games/pose/SignPose.js";
import {
  blank_sign,
  create_vocabulary,
  groups_of,
  is_sign,
  sign_id,
  sorted_signs,
  tidy_sign,
} from "../src/pages/games/pose/Signs.js";
import {
  beneath_sign,
  sign_movement,
} from "../src/pages/games/pose/SignMovement.js";
import {
  chain,
  pose_at,
  rotate,
} from "../src/pages/games/population/KitMovement.js";

const NONE = [0, 0, 0, 1];
const UP = wrist_for(WAYS.reader, WAYS.up);
/** A plain docent in the axes of a character: z up, -y ahead, its right side at -x; every joint without a turn of its own. */
function plain_body(size = 1) {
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
const skin = (size = 1) =>
  // a front that is a flat wall, 10 cm before the middle
  Float32Array.from(
    Array.from({ length: 400 }, (_, i) => [
      (((i % 5) - 2) * 0.01 + 0.0001) * size,
      -0.1 * size,
      (0.6 + (i / 400) * 0.7) * size,
    ]).flat(),
  );
const SHAPES = { flat: REST, S: REST };
const HAND = { shape: "S", near: "free", arm: [0, 0, 0], wrist: [0, 0, 0] };
const pose_of = (hands, left = "none") => ({
  left,
  face: null,
  positions: hands.map(([r, l], i) => ({
    at: i * 0.5,
    stop: true,
    r: { ...HAND, ...r },
    ...(l ? { l: { ...HAND, ...l } } : {}),
    head: [0, 0, 0],
    trunk: [0, 0, 0],
  })),
});
function prepared(pose, size = 1, face = []) {
  const body = plain_body(size),
    base = {
      turns: body.rest_turn.map((q) => [...q]),
      places: body.rest_place,
      values: {},
      holds: [],
    };
  return {
    body,
    base,
    sign: prepare_sign(body, base, pose, {
      shapes: SHAPES,
      spots: spots_of(body, [skin(size)]),
      face,
    }),
  };
}
const place = (body, now, name) =>
  chain(body, now.turns, now.places, body.joint[name]).p;
const near = (a, b, by, message) =>
  a.forEach((x, k) =>
    assert.ok(Math.abs(x - b[k]) < by, `${message ?? ""} ${a} and ${b}`),
  );

test("a hand at the chin is at the chin of every docent, however the head is held", () => {
  for (const size of [0.9, 1, 1.15])
    for (const head of [
      [0, 0, 0],
      [20, 10, 0],
    ]) {
      const pose = pose_of([[{ near: "chin", arm: [0, 0, 8] }]]);
      pose.positions[0].head = head;
      const { body, sign } = prepared(pose, size),
        now = sign.at(0),
        { joint, at } = spots_of(body, [skin(size)]).chin,
        { p, q } = chain(body, now.turns, now.places, joint);
      assert.equal(joint, body.joint.head);
      const turned = [
        ...[0].map(() => p),
        chain(
          {
            ...body,
            parent: [...body.parent, joint],
          },
          [...now.turns, NONE],
          [...now.places, at],
          body.parent.length,
        ).p,
      ][1];
      assert.ok(q);
      // 8 centimetres ahead of it, of this docent
      near(
        place(body, now, "hand_r"),
        [turned[0], turned[1] - 0.08 * size, turned[2]],
        0.004 * size,
      );
    }
});

test("the right hand can lie in the left palm, and goes along with it", () => {
  const pose = pose_of(
    [
      [
        { near: "palm", arm: [0, 2, 0] },
        { near: "belly", arm: [4, 0, 6], wrist: UP },
      ],
      [
        { near: "palm", arm: [0, 2, 0] },
        { near: "heart", arm: [4, 0, 6], wrist: UP },
      ],
    ],
    "own",
  );
  const { body, sign } = prepared(pose);
  const gaps = [0, 0.1, 0.25, 0.4, 0.5].map((t) => {
    const now = sign.at(t),
      [r, l] = ["hand_r", "hand_l"].map((name) => place(body, now, name));
    return r.map((x, k) => x - l[k]);
  });
  for (const gap of gaps) near(gap, gaps[0], 0.004);
  const up = (t) => place(body, sign.at(t), "hand_r")[2];
  assert.ok(up(0.5) > up(0) + 0.05);
});

test("a mirrored left hand does as the right one, and one that hangs is left alone", () => {
  const hand = { arm: [-5, 3, 4], wrist: [20, 10, 30] };
  const both = prepared(pose_of([[hand]], "mirror")),
    now = both.sign.at(0),
    [x, y, z] = place(both.body, now, "hand_r");
  near(place(both.body, now, "hand_l"), [-x, y, z], 1e-6);
  const one = prepared(pose_of([[hand]])),
    { turns } = one.sign.at(0);
  assert.deepEqual(
    turns[one.body.joint.upperarm_l],
    one.base.turns[one.body.joint.upperarm_l],
  );
});

test("played, it comes out of standing at ease and goes back to it, without a jump", () => {
  const { body, base, sign } = prepared(
    pose_of([[{}], [{ arm: [-8, 6, 6] }]]),
    1,
    [["mouthSmileLeft", 0.8]],
  );
  assert.ok(Math.abs(sign.long - (2 * LEAD + 0.5 + HOLD)) < 1e-9);
  for (const t of [0, sign.long]) {
    const now = sign.play(t);
    near(place(body, now, "hand_r"), place(body, base, "hand_r"), 1e-6);
    assert.equal(now.values.mouthSmileLeft, 0);
  }
  assert.equal(sign.play(LEAD + 0.2).values.mouthSmileLeft, 0.8);
  let before = place(body, sign.play(0), "hand_r");
  for (let t = 0.01; t <= sign.long; t += 0.01) {
    const now = place(body, sign.play(t), "hand_r");
    assert.ok(Math.hypot(...now.map((v, k) => v - before[k])) < 0.045);
    before = now;
  }
});

test("positions are added, taken away and moved in time, and the first is always at 0", () => {
  let pose = add_sign_position(BLANK_POSE, 0);
  pose = add_sign_position(pose, 1);
  pose = with_sign_step(pose, 1, 0.6);
  assert.deepEqual(
    pose.positions.map(({ at }) => Math.round(at * 100) / 100),
    [0, 0.6, 0.95],
  );
  pose = with_hand(pose, 2, "r", { shape: "S" });
  const less = remove_sign_position(pose, 0);
  assert.equal(less.positions[0].at, 0);
  assert.equal(less.positions.at(-1).r.shape, "S");
  assert.equal(BLANK_POSE.positions.length, 1);
});

test("a left hand with a part of its own begins where it was; without one nothing lies in its palm", () => {
  const own = with_left(BLANK_POSE, "own");
  assert.deepEqual(own.positions[0].l, BLANK_POSE.positions[0].r);
  const lying = with_hand(own, 0, "r", { near: "palm" });
  assert.equal(with_left(lying, "none").positions[0].r.near, "free");
  assert.ok(!("l" in with_left(lying, "none").positions[0]));
});

test("a pulled hand stays within reach", () => {
  const body = plain_body();
  near(pulled(body, "r", [0, 0, 0], [-0.0361, 0, 0]), [3.61, 0, 0], 0.01);
  assert.equal(pulled(body, "l", [0, 0, 0], [5, 0, 0])[0], 40);
});

test("the vocabulary is a tree of groups, searched by any of its words", () => {
  const entry = (meaning, group, more = {}) => ({
    ...blank_sign(meaning, group),
    ...more,
  });
  const signs = {
    a: entry("carpet", "the room/floor"),
    b: entry("torch", "the room", { weight: "weighty" }),
    c: entry("yes", "talk", { reads: "The fist nods." }),
    d: entry("alone", ""),
  };
  const tree = sorted_signs(signs);
  assert.equal(tree.count, 4);
  assert.deepEqual(
    tree.signs.map(([id]) => id),
    ["d"],
  );
  assert.deepEqual(
    tree.groups.map(({ name, count }) => [name, count]),
    [
      ["talk", 1],
      ["the room", 2],
    ],
  );
  assert.equal(tree.groups[1].groups[0].path, "the room/floor");
  assert.equal(sorted_signs(signs, { search: "FIST nods" }).count, 1);
  assert.equal(sorted_signs(signs, { weight: "weighty" }).count, 1);
  assert.equal(sorted_signs(signs, { search: "x" }).count, 0);
  assert.deepEqual(groups_of(signs), ["talk", "the room", "the room/floor"]);
});

test("an entry has an id of its own, made from its meaning", () => {
  assert.equal(
    sign_id("You were not invited here!", []),
    "you-were-not-invited-here",
  );
  assert.equal(sign_id("yes", ["yes", "yes-2"]), "yes-3");
  assert.equal(sign_id("1 2", []), "sign");
  assert.match(sign_id("a".repeat(80), []), /^[a-z][a-z0-9-]{0,63}$/);
});

test("entries are saved by themselves, and one that is taken out is gone", async () => {
  const sign = { ...blank_sign("yes", "talk"), pose: BLANK_POSE };
  assert.ok(is_sign(sign) && is_sign(tidy_sign(sign)));
  assert.ok(!is_sign({ ...sign, weight: "heavy" }));
  const sent = [];
  let run = null;
  const store = create_vocabulary({
    load: async () => ({ shapes: {} }),
    save: async (id, { shape }) => {
      sent.push([id, shape]);
      return { sign: shape && { ...shape, revision: `r${sent.length}` } };
    },
    keep: () => {},
    later: (go) => (run = go),
    never: () => {},
  });
  await store.start();
  store.change("yes", sign);
  assert.deepEqual(Object.keys(store.state().shapes), ["yes"]);
  await run();
  assert.equal(store.state().status, "saved");
  assert.equal(sent[0][1].meaning, "yes");
  store.change("yes", { ...sign, meaning: "" });
  assert.deepEqual(store.state().shapes, {});
  await run();
  assert.deepEqual(sent[1], ["yes", null]);
});

test("a hand is turned by saying where its fingers point and its palm faces", () => {
  assert.deepEqual(wrist_for(WAYS.up, WAYS.reader), [0, 0, 0]);
  for (const fingers of Object.keys(WAYS))
    for (const palm of Object.keys(WAYS)) {
      const wrist = wrist_for(WAYS[fingers], WAYS[palm]);
      if (wrist) assert.deepEqual(ways_of(wrist), { fingers, palm });
      else
        assert.equal(
          WAYS[fingers].findIndex(Boolean),
          WAYS[palm].findIndex(Boolean),
        );
    }
});

/** A movement that turns the head, holds a value and lasts three seconds, as `open_movement` gives it. */
const moving = {
  frames: 91,
  fps: 30,
  hold: [15, 75],
  turns: [["head", [0, 0, 0.2, Math.sqrt(1 - 0.04)]]],
  places: [],
  values: [["hair_up", [0.8]]],
};
const prepare_with = (pose, movement = moving) => {
  const { body, base } = prepared(pose_of([[{}]]));
  return {
    body,
    base,
    sign: prepare_sign(body, base, pose, {
      shapes: SHAPES,
      spots: spots_of(body, [skin(1)]),
      movement,
    }),
  };
};

test("a sign can be a movement of the whole docent and nothing else", () => {
  const pose = with_movement(null, "confront");
  assert.deepEqual(pose.positions, []);
  assert.ok(is_sign({ ...blank_sign("what's up"), pose }));
  assert.equal(with_movement(pose, null), null); // then it is no sign any more
  assert.ok(
    !is_sign({ ...blank_sign("x"), pose: { ...pose, movement: null } }),
  );
  const { body, sign } = prepare_with(pose);
  assert.equal(sign.long, 3);
  for (const now of [sign.at(), sign.play(1.5)]) {
    assert.ok(Math.abs(now.values.hair_up - 0.8) < 1e-9);
    assert.notDeepEqual(
      now.turns[body.joint.head],
      body.rest_turn[body.joint.head],
    );
  }
});

test("hands are laid over the movement a sign goes with; its hair goes on when they are down", () => {
  const pose = with_movement(
      pose_of([[{ near: "chin", arm: [0, 0, 8] }]]),
      "x",
    ),
    { body, sign } = prepare_with(pose),
    alone = prepare_with(with_movement(null, "x")).sign;
  assert.equal(sign.long, 3);
  const up = sign.play(LEAD),
    later = sign.play(2.5);
  assert.ok(Math.abs(up.values.hair_up - 0.8) < 1e-9);
  // at the chin, though the movement has turned the head
  const { joint, at } = spots_of(body, [skin(1)]).chin,
    { p, q } = chain(body, up.turns, up.places, joint);
  const chin = rotate(q, at).map((x, k) => x + p[k]);
  near(place(body, up, "hand_r"), [chin[0], chin[1] - 0.08, chin[2]], 0.004);
  later.turns.forEach((q, j) => near(q, alone.play(2.5).turns[j], 1e-6));
});

test("a sign is played like any movement, and the docent stays alive beneath it", () => {
  const { body } = prepared(pose_of([[{}]]));
  body.skin = [skin(1)];
  const rest = { ...moving, cycle: true, name: "idle" },
    given = { rest, shapes: SHAPES };
  const whole = sign_movement("what", with_movement(null, "x"), {
    ...given,
    movement: moving,
  });
  assert.equal(whole.turns, moving.turns); // it is that movement
  const yes = sign_movement("yes", pose_of([[{}], [{}]]), given);
  assert.ok(
    Math.abs((yes.frames - 1) / yes.fps - (2 * LEAD + 0.5 + HOLD)) < 0.04,
  );
  const now = pose_at(body, yes, LEAD),
    free = pose_at(body, rest, LEAD);
  near(now.turns[body.joint.head], free.turns[body.joint.head], 1e-9);
  assert.notDeepEqual(
    now.turns[body.joint.upperarm_r],
    free.turns[body.joint.upperarm_r],
  );
  near(
    pose_at(body, yes, 0).turns[body.joint.upperarm_r],
    free.turns[body.joint.upperarm_r],
    1e-9,
  );
});

test("turned round, its back is to the reader, and hands stay where they are on the body", () => {
  const pose = pose_of([[{ near: "chin", arm: [0, 0, 8] }]]),
    ahead = prepared(pose),
    round = prepared(with_turned(pose, 180)),
    [x, y, z] = place(ahead.body, ahead.sign.at(0), "hand_r");
  const root = round.body.joint.Root;
  assert.notEqual(root, undefined);
  near(place(round.body, round.sign.at(0), "hand_r"), [-x, -y, z], 1e-6);
  near(
    place(round.body, round.sign.play(0), "head"),
    place(ahead.body, ahead.sign.play(0), "head"),
    1e-9,
  );
});

test("a manner lies beneath the hands, and lends a sign with a body of its own only its face", async () => {
  const delight = { ...moving, name: "delight" },
    wave = { ...moving, name: "wave", base: delight },
    asked = [];
  const library = async (name, under) => {
    asked.push([name, under]);
    return { delight, wave, startle: { ...moving, name } }[name];
  };
  const how = { under: "walk", manner: "delight" };
  assert.deepEqual(await beneath_sign(library, { movement: null }, how), {
    movement: delight,
    manner: null,
  });
  assert.equal(
    (await beneath_sign(library, { movement: "wave" }, how)).manner,
    null,
  );
  assert.deepEqual(asked.at(-1), ["wave", "delight"]);
  const own = await beneath_sign(library, { movement: "startle" }, how);
  assert.equal(own.manner, delight);

  const { body, base } = prepared(pose_of([[{}]])),
    said = (values) =>
      prepare_sign(body, base, with_movement(null, "startle"), {
        shapes: SHAPES,
        spots: {},
        movement: { ...moving, values },
        manner: {
          ...moving,
          values: [
            ["hairRoll1", [0.9]],
            ["mouthSmileLeft", [0.5]],
          ],
        },
      }).play(1.5).values;
  const startled = said([["hairAlert", [1]]]);
  assert.ok(Math.abs(startled.mouthSmileLeft - 0.5) < 1e-9);
  assert.equal(startled.hairRoll1, undefined); // its own hair goes first
  assert.ok(said([]).hairRoll1 > 0.89);
});
