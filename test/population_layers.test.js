import assert from "node:assert/strict";
import test from "node:test";
import {
  ground_of,
  stack_movements,
} from "../src/pages/games/population/KitLayers.js";
import {
  open_movement,
  pose_at,
  values_at,
} from "../src/pages/games/population/KitMovement.js";

const STILL = [0, 0, 0, 1],
  names = ["Root", "arm", "leg", "head"];
const body = {
  joint: Object.fromEntries(names.map((name, i) => [name, i])),
  parent: [-1, 0, 0, 0],
  head: names.map(() => [0, 0, 0]),
  rest: names.map(() => STILL),
  rest_turn: names.map(() => STILL),
  rest_place: names.map(() => [0, 0, 0]),
  reach: names.map(() => 1),
};
const pack = (rows, scale) =>
  Buffer.from(
    Int16Array.from(rows.flat(), (x) => Math.round(x * scale)).buffer,
  ).toString("base64");
/** Turns about x, in degrees, a frame each. */
const turned = (...degrees) =>
  pack(
    degrees.map((d) => [
      Math.sin((d * Math.PI) / 360),
      0,
      0,
      Math.cos((d * Math.PI) / 360),
    ]),
    32767,
  );
const angle = (q) => (2 * Math.atan2(q[0], q[3]) * 180) / Math.PI;
const near = (a, b, by = 0.02) =>
  assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const file = (doc) => ({
  schema: "fracto-movement/1",
  fps: 1,
  rules: [],
  turns: {},
  places: {},
  values: {},
  ...doc,
});
const FILES = {
  // over and over, three seconds long; the last frame is the first again
  walk: file({
    name: "walk",
    frames: 4,
    cycle: true,
    stage: { at: [0, -1, 0], turn: 90 },
    turns: { arm: turned(0, 30, -30, 0), leg: turned(0, 20, -20, 0) },
    values: { smile: pack([0.2, 0.2, 0.2, 0.2], 10000) },
  }),
  idle: file({ name: "idle", frames: 1 }),
  greet: file({
    name: "greet",
    over: "idle",
    frames: 6,
    turns: { arm: turned(100), head: turned(0, 0, 5, 5, 0, 0) },
    adds: ["head"],
    much: { arm: pack([0, 0.5, 1, 1, 0.5, 0], 10000) },
    values: { smile: pack([0, 0.5, 0.5, 0.5, 0.5, 0], 10000) },
  }),
  // a layer on a layer
  wave: file({
    name: "wave",
    over: "greet",
    frames: 6,
    turns: { arm: turned(0, 0, 10, -10, 0, 0) },
    adds: ["arm"],
  }),
};
const library = (files = FILES) =>
  stack_movements(async (name) => {
    if (!files[name]) throw new Error("missing");
    return open_movement(files[name]);
  });

test("a layer takes over its own joints, as far as it says, and leaves the rest", async () => {
  const greet = await library()("greet", "walk"),
    at = (t) => pose_at(body, greet, t).turns;
  near(angle(at(1)[1]), 65); // half way from where the walk has the arm
  near(angle(at(2)[1]), 100);
  near(angle(at(2)[2]), -20); // the leg walks on
  near(angle(at(2)[3]), 5); // the head is only moved from where it is
  near(angle(at(5)[1]), angle(pose_at(body, greet.base, 2).turns[1]));
});

test("of a value in both, the stronger counts, so that nobody smiles twice", async () => {
  const greet = await library()("greet", "walk");
  near(values_at(greet, 2).smile, 0.5);
  near(pose_at(body, greet, 0).values.smile, 0.2);
});

test("what lies beneath goes on at its own pace", async () => {
  const greet = await library()("greet", "walk");
  // the greeting begins again, the walk is one second into its step
  near(angle(pose_at(body, greet, 0, 7).turns[2]), 20);
});

test("a change of what lies beneath shows in every layer on it", async () => {
  const files = {
    ...FILES,
    walk: { ...FILES.walk, turns: { leg: turned(40, 40, 40, 40) } },
  };
  near(
    angle(pose_at(body, await library(files)("wave", "walk"), 2).turns[2]),
    40,
  );
});

test("a layer lies on another, in time with it, and on whatever is asked for", async () => {
  const get = library(),
    wave = await get("wave"),
    walking = await get("wave", "walk");
  near(angle(pose_at(body, wave, 2).turns[1]), 110);
  near(angle(pose_at(body, wave, 3, 9).turns[1]), 90);
  assert.equal(ground_of(wave).name, "idle");
  assert.equal(ground_of(walking).name, "walk");
  // where one walks is where one greets walking
  assert.deepEqual([walking.stage, walking.clings], [FILES.walk.stage, true]);
  assert.equal(await get("walk", "idle"), await get("walk", "idle"));
  assert.equal((await get("walk", "idle")).base, undefined);
});

test("a layer can hold the one beneath it for as long as it needs", async () => {
  const files = {
      ...FILES,
      wave: { ...FILES.wave, frames: 9, waits: { at: 2, frames: 3 } },
    },
    wave = await library(files)("wave", "walk"),
    arm = (t) => angle(pose_at(body, wave.base, t, 0).turns[1]),
    head = (t) => angle(pose_at(body, wave, t, 0).turns[3]);
  near(arm(2), 100);
  for (const t of [2, 3.5, 5]) near(head(t), 5); // the greeting stands still
  near(head(7), 0); // and ends three seconds later
  // what they both lie on does not wait
  near(angle(pose_at(body, wave, 4, 4).turns[2]), 20);
});

test("a posture lies between a movement and a gesture, and lasts as long as that", async () => {
  const files = {
      ...FILES,
      wave: { ...FILES.wave, frames: 9, waits: { at: 2, frames: 3 } },
      turned: file({
        name: "turned",
        over: "idle",
        frames: 5,
        fits: [1, 3],
        turns: { Root: turned(0, 40, 40, 40, 0) },
        adds: ["Root"],
      }),
    },
    get = library(files),
    wave = await get("wave", ["walk", "turned"]),
    root = (t) => angle(pose_at(body, wave, t, 0).turns[0]);
  // there after a second, as alone; back in the last one, whatever the greeting between them waits for
  [0, 40, 40, 40, 40, 40, 40, 40, 0].forEach((x, t) => near(root(t), x));
  near(root(0.5), 20);
  near(root(7.5), 20);
  assert.equal(ground_of(wave).name, "walk");
  near(angle(pose_at(body, wave, 2, 1).turns[2]), 20); // the leg walks on
  const alone = await get("turned", "walk");
  near(angle(pose_at(body, alone, 3.5, 0).turns[0]), 20);
  await assert.rejects(get("wave", ["walk", "idle"]), /movement_is_no_layer/);
});

test("a movement that lies on itself is refused, a missing one can be tried again", async () => {
  const files = { a: { ...FILES.wave, name: "a", over: "a" } },
    get = library(files);
  await assert.rejects(get("a"), /movement_lies_on_itself/);
  await assert.rejects(get("walk"), /missing/);
  files.walk = FILES.walk;
  await new Promise((done) => setTimeout(done));
  assert.equal((await get("walk")).name, "walk");
});
