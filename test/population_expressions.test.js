import assert from "node:assert/strict";
import test from "node:test";
import {
  open_expressions,
  wear,
} from "../src/pages/games/population/KitExpressions.js";
import { values_at } from "../src/pages/games/population/KitMovement.js";
import { create_movement_library } from "../src/pages/games/population/PopulationApi.js";

const file = (expressions) => ({
  schema: "fracto-expressions/1",
  expressions,
});
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-4, `${a} is not ${b}`);
const row = (...values) =>
  Buffer.from(Int16Array.from(values, (x) => x * 10000).buffer).toString(
    "base64",
  );

test("an expression is made from others, each side in its own measure", () => {
  const made = open_expressions(
    file({
      wry: {
        from: { smile: { left: 0.5, right: 0.25 } },
        values: { cheekLeft: 0, jawOpen: 0.2 },
      },
      smile: { values: { mouthLeft: 0.8, mouthRight: 0.8, cheekLeft: 0.6 } },
      both: { from: { smile: 1, wry: 1 } },
    }),
  );
  assert.deepEqual(Object.fromEntries(made.get("wry")), {
    mouthLeft: 0.4,
    mouthRight: 0.2,
    jawOpen: 0.2,
  });
  near(Object.fromEntries(made.get("both")).mouthLeft, 0.8 + 0.4 * 0.2);
  assert.throws(
    () =>
      open_expressions(file({ a: { from: { b: 1 } }, b: { from: { a: 1 } } })),
    /expression_is_made_from_itself/,
  );
  assert.throws(
    () => open_expressions(file({ a: { from: { nobody: 1 } } })),
    /expression_not_found/,
  );
});

test("what a movement does itself goes on beneath the expression it wears", () => {
  const expressions = open_expressions(file({ smile: { values: { a: 0.5 } } })),
    all = new Map(
      wear(
        [
          ["a", [0.2, 0.2]],
          ["b", [1, 1]],
        ],
        [["smile", [0, 1]]],
        expressions,
      ),
    );
  near(all.get("a")[0], 0.2);
  near(all.get("a")[1], 0.6);
  assert.deepEqual(all.get("b"), [1, 1]);
  assert.throws(() => wear([], [["frown", [1]]], expressions), /not_found/);
});

test("a changed smile shows in every movement that wears it, and in what lies on it", async () => {
  const movement = (name, more = {}) => ({
    schema: "fracto-movement/1",
    name,
    fps: 1,
    frames: 3,
    rules: [],
    turns: {},
    places: {},
    values: {},
    ...more,
  });
  const at = async (amount) => {
    const files = {
      expressions: file({
        smile: { values: { mouth: amount } },
        broad: { from: { smile: 0.5 } },
      }),
      idle: movement("idle"),
      joy: movement("joy", { expressions: { smile: row(0, 1, 0) } }),
      greet: movement("greet", {
        over: "idle",
        much: {},
        expressions: { broad: row(0, 1, 1) },
      }),
    };
    let asked = 0;
    const library = create_movement_library(
      "docent",
      async (url) => {
        const name = url.split("/").at(-1).replace(".json", "");
        if (name === "expressions") asked++;
        return { ok: true, json: async () => files[name] };
      },
      "/",
    );
    const [joy, greet, on_joy] = await Promise.all([
      library("joy"),
      library("greet"),
      library("greet", "joy"),
    ]);
    assert.equal(asked, 1);
    return [joy, greet, on_joy].map((each) => values_at(each, 1).mouth);
  };
  const [joy, greet, on_joy] = await at(0.8);
  near(joy, 0.8);
  near(greet, 0.4);
  near(on_joy, 0.8); // the stronger of the two, not both
  const [more] = await at(0.9);
  near(more, 0.9);
});
