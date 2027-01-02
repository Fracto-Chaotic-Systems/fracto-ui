import assert from "node:assert/strict";
import test from "node:test";
import {
  act_groups,
  act_label,
  flat_groups,
  sign_groups,
  without_signs,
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
        manners: ["delight"],
      }),
      "/",
    ),
    {
      names: ["idle", "eye_roll"],
      groups: [{ title: "Eyes", names: ["eye_roll"] }],
      under: ["idle"],
      postures: ["torso_left"],
      manners: ["delight"],
    },
  );
  assert.deepEqual(
    await list_scripts("docent", answer({ scripts: ["intro"] }), "/"),
    { names: ["intro"], groups: [] },
  );
  assert.equal(await list_scripts("docent", answer({}, false), "/"), null);
});

test("signs that are made are listed as in the vocabulary, and take the place of the movements they are", () => {
  const sign = (meaning, group, pose) => ({
    meaning,
    group,
    why: "",
    reads: "",
    context: "",
    note: "",
    pose,
  });
  const signs = {
    "whats-up": sign("what's up?", "talk", {
      movement: "confront",
      positions: [],
    }),
    glad: sign("glad", "talk/more", { movement: "delight", positions: [{}] }),
    later: sign("later", "talk", null),
  };
  const listed = sign_groups(signs, "Signs");
  assert.deepEqual(
    [listed.title, listed.names, listed.groups],
    [
      "Signs",
      [],
      [
        {
          title: "talk",
          names: ["sign:whats-up"],
          groups: [{ title: "more", names: ["sign:glad"], groups: [] }],
        },
      ],
    ],
  );
  assert.equal(listed.labels["sign:whats-up"], "what's up?");
  assert.deepEqual(flat_groups(listed), [
    { title: "Signs / talk", names: ["sign:whats-up"] },
    { title: "Signs / talk / more", names: ["sign:glad"] },
  ]);
  // hands over a movement do not make the movement a sign
  assert.deepEqual(
    without_signs({ names: ["hop", "confront", "delight"], under: [] }, signs),
    { names: ["hop", "delight"], under: [] },
  );
  assert.equal(sign_groups({}, "Signs"), null);
});
