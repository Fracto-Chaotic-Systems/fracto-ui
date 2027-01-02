import assert from "node:assert/strict";
import test from "node:test";
import {
  changes_of,
  held_back,
  kept_sign,
  list_changes,
  made_of,
  reached_by,
  resolve_signs,
  tidy_pose,
  with_changes,
  without_change,
} from "../src/pages/games/pose/Cascade.js";
import {
  BLANK_POSE,
  add_sign_position,
  remove_sign_position,
  with_body,
  with_hand,
  with_left,
  with_sign_step,
  with_turned,
} from "../src/pages/games/pose/SignPose.js";
import {
  blank_sign,
  is_sign,
  sorted_signs,
  tidy_sign,
} from "../src/pages/games/pose/Signs.js";

/** Three positions of one hand behind the back. */
const POLITE = tidy_pose({
  ...add_sign_position(add_sign_position(BLANK_POSE, 0), 1),
  movement: "withdraw",
});
const vocabulary = (polite, more = {}) => ({
  polite: { ...blank_sign("polite"), pose: polite },
  hostile: {
    ...blank_sign("hostile"),
    of: "polite",
    pose: { turned: 180 },
  },
  ...more,
});

test("what is changed in the polite form is changed in the hostile one", () => {
  const before = resolve_signs(vocabulary(POLITE)).hostile.pose;
  assert.deepEqual(before, { ...POLITE, turned: 180 });
  // the hands, exactly placed
  const placed = with_hand(POLITE, 1, "r", { arm: [3, -7, -9] }),
    after = resolve_signs(vocabulary(placed)).hostile.pose;
  assert.deepEqual(after.positions[1].r.arm, [3, -7, -9]);
  assert.equal(after.turned, 180);
  // but what the variant says itself stays as it says it
  const turned = resolve_signs(vocabulary(with_turned(placed, 20)));
  assert.equal(turned.hostile.pose.turned, 180);
});

test("one change of one hand leaves everything else to follow", () => {
  const own = with_hand(POLITE, 1, "r", { wrist: [30, 0, 0] }),
    changes = changes_of(POLITE, own);
  assert.deepEqual(changes, {
    positions: { at: { 1: { r: { wrist: [30, 0, 0] } } } },
  });
  const base = with_hand(
      with_sign_step(with_hand(POLITE, 1, "r", { shape: "A" }), 1, 0.8),
      1,
      "r",
      { wrist: [5, 5, 5] },
    ),
    now = with_changes(base, changes).positions;
  assert.equal(now[1].r.shape, "A");
  assert.deepEqual(now[1].r.wrist, [30, 0, 0]);
  assert.deepEqual(
    now.map(({ at }) => at),
    [0, 0.8, 1.15],
  );
});

test("whatever is done to a variant, it is that again when it is opened", () => {
  const ways = [
    (pose) => pose,
    (pose) => with_turned(pose, 90),
    (pose) => with_sign_step(pose, 2, 1),
    (pose) => with_body(pose, 0, { head: [5, 0, 0] }),
    (pose) => with_left(pose, "own"),
    (pose) => with_hand(with_left(pose, "own"), 2, "l", { near: "chin" }),
    (pose) => with_left(pose, "mirror"),
    (pose) => add_sign_position(pose, 2),
    (pose) => add_sign_position(pose, 0),
    (pose) => remove_sign_position(pose, 1),
    (pose) => ({ ...pose, movement: null, face: "smile" }),
  ];
  for (const base of [POLITE, with_left(POLITE, "own")])
    for (const way of ways) {
      const pose = tidy_pose(way(base));
      assert.deepEqual(with_changes(base, changes_of(base, pose)), pose);
    }
});

test("positions added at the end stay at the end when the other sign grows", () => {
  const changes = changes_of(POLITE, add_sign_position(POLITE, 2, 0.5)),
    grown = add_sign_position(POLITE, 2, 0.2),
    now = with_changes(grown, changes).positions;
  assert.deepEqual(
    now.map(({ at }) => at),
    [0, 0.35, 0.7, 0.9, 1.4],
  );
});

test("a variant can have variants; one that goes round in a circle has no pose", () => {
  const signs = vocabulary(POLITE, {
    colder: { ...blank_sign("colder"), of: "hostile", pose: { face: "stern" } },
    a: { ...blank_sign("a"), of: "b", pose: {} },
    b: { ...blank_sign("b"), of: "a", pose: {} },
    lost: { ...blank_sign("lost"), of: "nobody", pose: {} },
  });
  const now = resolve_signs(signs);
  assert.deepEqual(now.colder.pose, { ...POLITE, turned: 180, face: "stern" });
  for (const id of ["a", "b", "lost"]) assert.equal(now[id].pose, null, id);
  assert.deepEqual(reached_by(now, "of", "polite"), ["hostile", "colder"]);
  // what is kept is what was there
  for (const id of ["polite", "hostile", "colder"]) {
    const kept = tidy_sign(kept_sign(now[id], now));
    assert.deepEqual(kept.pose, signs[id].pose);
    assert.ok(is_sign(kept));
  }
});

test("changes are listed one by one, and each can be given up", () => {
  const own = with_turned(
      with_hand(POLITE, 1, "r", { wrist: [30, 0, 0], shape: "A" }),
      180,
    ),
    changes = changes_of(POLITE, own),
    listed = list_changes(changes);
  assert.deepEqual(
    listed.map(({ what, position, side }) => [what, position, side]),
    [
      ["turned", null, null],
      ["shape", 1, "r"],
      ["wrist", 1, "r"],
    ],
  );
  const less = without_change(changes, listed[2].path);
  assert.deepEqual(less.positions.at[1], { r: { shape: "A" } });
  assert.deepEqual(
    listed.reduce((now, { path }) => without_change(now, path), changes),
    {},
  );
});

test("it can be told what a sign is made of, and what a letter reaches", () => {
  const greet = {
    ...blank_sign("greet"),
    pose: { ...with_hand(POLITE, 0, "r", { shape: "A" }), face: "smile" },
  };
  assert.deepEqual(made_of(greet), {
    of: null,
    movement: "withdraw",
    face: "smile",
    shapes: ["A", "flat"],
  });
  const signs = resolve_signs({
    greet,
    warmly: { ...blank_sign("warmly"), of: "greet", pose: { face: "happy" } },
    yes: { ...blank_sign("yes"), pose: POLITE },
  });
  assert.deepEqual(reached_by(signs, "shape", "A"), ["greet", "warmly"]);
  assert.deepEqual(reached_by(signs, "movement", "withdraw").length, 3);
});

test("variants stand below the sign they vary", () => {
  const listed = sorted_signs(vocabulary(POLITE)).signs;
  assert.deepEqual(
    listed.map(([id, , depth]) => [id, depth]),
    [
      ["polite", 0],
      ["hostile", 1],
    ],
  );
});

test("variants can also stay as they were; then the difference is their own", () => {
  const before = resolve_signs(vocabulary(POLITE)),
    next = with_hand(POLITE, 1, "r", { arm: [3, -7, -9] }),
    now = vocabulary(next),
    held = held_back(now, { hostile: before.hostile }, next),
    after = resolve_signs({ ...now, ...held });
  assert.deepEqual(after.hostile.pose, before.hostile.pose);
  assert.deepEqual(held.hostile.pose, {
    turned: 180,
    positions: { at: { 1: { r: { arm: POLITE.positions[1].r.arm } } } },
  });
  // and goes on following in everything else
  const later = with_body(next, 0, { head: [9, 0, 0] });
  assert.deepEqual(
    resolve_signs({ ...vocabulary(later), ...held }).hostile.pose.positions[0]
      .head,
    [9, 0, 0],
  );
});
