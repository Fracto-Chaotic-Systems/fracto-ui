import assert from "node:assert/strict";
import test from "node:test";
import {
  act_groups,
  act_label,
} from "../src/pages/games/population/PopulationActs.js";
import {
  list_movements,
  list_scripts,
} from "../src/pages/games/population/PopulationApi.js";

const answer =
  (body, ok = true) =>
  async () => ({
    ok,
    json: async () => body,
  });

test("movements come in the species' groups, and none is lost", () => {
  const groups = act_groups({
    names: ["idle", "hop", "wave", "eye_roll"],
    groups: [
      { title: "Eyes", names: ["eye_roll", "gone"] },
      { title: "Whole body", names: ["idle", "hop", "eye_roll"] },
      { title: "Empty", names: ["gone"] },
    ],
  });
  assert.deepEqual(groups, [
    { title: "Eyes", names: ["eye_roll"] },
    { title: "Whole body", names: ["idle", "hop"] },
    { title: null, names: ["wave"] },
  ]);
  assert.deepEqual(act_groups({ names: ["intro"] }), [
    { title: null, names: ["intro"] },
  ]);
  assert.equal(act_label("look_left"), "look left");
});

test("the lists are read with their groups, or without", async () => {
  assert.deepEqual(
    await list_movements(
      "docent",
      answer({
        movements: ["idle", "eye_roll"],
        groups: [{ title: "Eyes", movements: ["eye_roll"] }],
        under: ["idle"],
        postures: ["torso_left"],
      }),
      "/",
    ),
    {
      names: ["idle", "eye_roll"],
      groups: [{ title: "Eyes", names: ["eye_roll"] }],
      under: ["idle"],
      postures: ["torso_left"],
    },
  );
  assert.deepEqual(
    await list_scripts("docent", answer({ scripts: ["intro"] }), "/"),
    { names: ["intro"], groups: [] },
  );
  assert.equal(await list_scripts("docent", answer({}, false), "/"), null);
});
