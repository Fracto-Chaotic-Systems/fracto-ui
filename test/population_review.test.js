import assert from "node:assert/strict";
import test from "node:test";
import {
  EMPTY_REVIEW,
  change_gene,
  gene_groups,
  gene_step,
  is_changed,
  review_counts,
  with_genes,
  worlds_of,
} from "../src/pages/games/population/PopulationReview.js";
import {
  create_movement_library,
  save_review,
} from "../src/pages/games/population/PopulationApi.js";

const person = {
  id: "docent-w05-01",
  world: 5,
  genes: { age: 0.7, "hair.style": "fern" },
};
const population = {
  individuals: [
    person,
    { ...person, id: "docent-w05-02" },
    { ...person, id: "docent-w09-01", world: 9 },
  ],
  edits: {
    "docent-w05-02": {
      genes: {},
      verdict: "approved",
      note: "",
      revision: "a",
    },
  },
};

test("a gene put back to the docent's own value is no change", () => {
  const older = change_gene(person, EMPTY_REVIEW, "age", 0.9);
  assert.deepEqual(with_genes(person, older).genes, {
    age: 0.9,
    "hair.style": "fern",
  });
  assert.equal(is_changed(older, EMPTY_REVIEW), true);
  assert.equal(
    is_changed(change_gene(person, older, "age", 0.7), EMPTY_REVIEW),
    false,
  );
  assert.equal(
    is_changed(change_gene(person, older, "age", undefined), EMPTY_REVIEW),
    false,
  );
  assert.equal(is_changed({ ...EMPTY_REVIEW, note: " " }, EMPTY_REVIEW), false);
});

test("docents are listed by world and by verdict", () => {
  assert.deepEqual(
    worlds_of(population).map((w) => [w.world, w.people.length]),
    [
      [5, 2],
      [9, 1],
    ],
  );
  assert.deepEqual(
    worlds_of(population, "approved").map((w) => w.people[0].id),
    ["docent-w05-02"],
  );
  assert.deepEqual(review_counts(population), {
    approved: 1,
    revise: 0,
    open: 2,
  });
});

test("groups follow the kit, and sliders get a sensible step", () => {
  const kit = {
    groups: ["head", "tails", "other"],
    genes: [
      { name: "a", group: "head" },
      { name: "b", group: "other" },
    ],
  };
  assert.deepEqual(
    gene_groups(kit).map((g) => g.title),
    ["head", "other"],
  );
  assert.equal(gene_step([0, 1]), 0.01);
  assert.equal(gene_step([0.012, 0.022]), 0.0001);
});

test("a movement is fetched once, and again only after a failure", async () => {
  let calls = 0;
  const request = async () => {
    calls += 1;
    return calls === 1
      ? { ok: false, json: async () => ({}) }
      : {
          ok: true,
          json: async () => ({ schema: "fracto-movement/1", name: "hop" }),
        };
  };
  const library = create_movement_library("docent", request, "/");
  await assert.rejects(library("hop"), /population_failed/);
  assert.equal((await library("hop")).name, "hop");
  await library("hop");
  assert.equal(calls, 2);
});

test("a conflict on saving is told apart from other failures", async () => {
  const answer = (error) => async (url, init) => {
    assert.equal(
      url,
      "/api/asset/environment-catalog/populations/docent/individuals/docent-w05-01",
    );
    assert.equal(init.method, "PATCH");
    return { ok: false, json: async () => ({ error }) };
  };
  await assert.rejects(
    save_review(
      "docent",
      person.id,
      EMPTY_REVIEW,
      answer("file_conflict"),
      "/",
    ),
    /file_conflict/,
  );
  await assert.rejects(
    save_review("docent", person.id, EMPTY_REVIEW, answer("boom"), "/"),
    /population_failed/,
  );
});
