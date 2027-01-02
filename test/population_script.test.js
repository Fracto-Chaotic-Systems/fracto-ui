import assert from "node:assert/strict";
import test from "node:test";
import { ARRIVAL_WAIT } from "../src/pages/games/pedestal/Arrival.js";
import {
  part_at,
  perform_at,
  prepare_script,
} from "../src/pages/games/population/KitScript.js";

const FPS = 30;
/** A movement of one root and one arm; `to`: metres, `turn`: about the upright, at its end. */
const movement = (
  name,
  frames,
  to = [0, 0, 0],
  { turn = 0, arm = [0, 0] } = {},
) => {
  const each = (make) =>
      Array.from({ length: frames }, (_, f) => make(f / (frames - 1))),
    about = (axis, angle) =>
      axis.map((x) => x * Math.sin(angle / 2)).concat(Math.cos(angle / 2));
  return {
    name,
    fps: FPS,
    frames,
    turns: [
      ["Root", each((t) => about([0, 0, 1], turn * t)).flat()],
      [
        "arm",
        each((t) => about([1, 0, 0], arm[0] + (arm[1] - arm[0]) * t)).flat(),
      ],
    ],
    places: [["Root", each((t) => to.map((x) => x * t)).flat()]],
    values: [],
  };
};
const MOVEMENTS = Object.fromEntries(
  [
    movement("drop", 31),
    movement("hop", 31, [0, -1, -0.1]),
    movement("bow", 31),
    movement("round", 31, [0, -1, 0], { turn: Math.PI / 2 }),
    movement("stiff", 31, [0, 0, 0], { arm: [1, 1] }),
  ].map((item) => [item.name, item]),
);
const body = () => ({
  joint: { Root: 0, arm: 1 },
  parent: [-1, 0],
  reach: [1, 1],
  rest_turn: [
    [0, 0, 0, 1],
    [0, 0, 0, 1],
  ],
  rest_place: [
    [0, 0, 0],
    [0, 0, 1],
  ],
});
const libraries = (scripts) => ({
  movement: async (name) => MOVEMENTS[name] ?? assert.fail(name),
  script: async (name) => ({
    schema: "fracto-script/1",
    name,
    steps: scripts[name],
  }),
});
const move = (name) => ({ movement: name }),
  call = (name) => ({ script: name });
const near = (a, b) =>
  a.forEach((x, k) => assert.ok(Math.abs(x - b[k]) < 1e-6, `${a} is not ${b}`));
const place = (who, script, t) => perform_at(who, script, t).pose.places[0];

test("the intro drops, hops and attends, each from where the last one ended", async () => {
  const script = await prepare_script(
      "intro",
      libraries({ intro: ["drop", "hop", "bow"].map(move) }),
    ),
    who = body(),
    [drop, hop, bow] = script.parts;
  assert.deepEqual([drop.start, drop.lead], [0, ARRIVAL_WAIT]);
  assert.equal(perform_at(who, script, 0.1).pose, null); // only the light yet
  assert.ok(perform_at(who, script, 0.1).light > 0);
  near(place(who, script, hop.start), [0, 0, 0]);
  near(place(who, script, bow.start), [0, -1, -0.1]);
  near(place(who, script, bow.start + 0.5), [0, -1, -0.1]); // not back on the pedestal
  near(place(who, script, script.seconds + 5), [0, -1, -0.1]); // and there it rests
  assert.equal(part_at(script, hop.start - 1e-6), 0);
  assert.equal(part_at(script, hop.start), 1);
});

test("a script calls others, and place and direction are carried through", async () => {
  const script = await prepare_script(
    "promenade",
    libraries({
      promenade: [call("corner"), call("corner"), move("hop")],
      corner: [move("round")],
    }),
  );
  assert.deepEqual(
    script.parts.map(({ path, name }) => [...path, name].join("/")),
    ["promenade/corner/round", "promenade/corner/round", "promenade/hop"],
  );
  // one forward and turn left, one forward and turn left, one forward: three sides of a square
  const who = body();
  near(place(who, script, script.parts[1].start), [0, -1, 0]);
  near(place(who, script, script.parts[2].start), [1, -1, 0]);
  near(place(who, script, script.seconds), [1, 0, -0.1]);
});

test("a step can be a sign of the vocabulary", async () => {
  const script = await prepare_script("s", {
    ...libraries({ s: [move("hop"), { sign: "to-attend" }] }),
    sign: async (name) => ({ ...MOVEMENTS.bow, name }),
  });
  assert.equal(script.parts[1].name, "to-attend");
  const how = [];
  const flirty = await prepare_script("s", {
    ...libraries({ s: [{ sign: "hello-afar", manner: "flirt" }] }),
    sign: async (name, { manner }) => {
      how.push(manner);
      return MOVEMENTS.bow;
    },
  });
  assert.deepEqual(how, ["flirt"]);
  assert.equal(flirty.parts[0].name, "hello-afar (flirt)");
  await assert.rejects(
    prepare_script("s", libraries({ s: [{ movement: "hop", manner: "shy" }] })),
    /script_direction_unknown/,
  );
  near(place(body(), script, script.seconds), [0, -1, -0.1]);
});

test("a second drop comes down on the pedestal again", async () => {
  const script = await prepare_script(
    "twice",
    libraries({ twice: ["drop", "hop", "drop"].map(move) }),
  );
  near(place(body(), script, script.seconds), [0, 0, 0]);
});

test("a pose that does not fit is taken over smoothly", async () => {
  const script = await prepare_script(
      "s",
      libraries({ s: ["bow", "stiff"].map(move) }),
    ),
    who = body(),
    { start } = script.parts[1],
    arm = (t) => perform_at(who, script, t).pose.turns[1][0];
  assert.ok(Math.abs(arm(start)) < 1e-6);
  let last = 0;
  for (let t = start; t < start + 0.3; t += 1 / 60) {
    assert.ok(arm(t) >= last - 1e-9 && arm(t) - last < 0.1);
    last = arm(t);
  }
  assert.ok(Math.abs(last - Math.sin(0.5)) < 1e-6);
});

test("what cannot be played is refused", async () => {
  const refuse = (scripts, why) =>
    assert.rejects(prepare_script("a", libraries(scripts)), why);
  await refuse({ a: [] }, /script_schema/);
  await refuse({ a: [{ walk: "carpet" }] }, /script_direction_unknown/);
  await refuse(
    { a: [{ movement: "hop", script: "b" }] },
    /script_direction_unknown/,
  );
  await refuse({ a: [call("b")], b: [call("a")] }, /script_calls_itself/);
});
