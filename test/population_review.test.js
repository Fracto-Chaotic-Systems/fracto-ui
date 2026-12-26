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
} from "../src/pages/games/population/PopulationReview.js";
import {
  build_population_tree,
  population_ancestors,
  resolve_population_selection,
} from "../src/pages/games/population/PopulationTree.js";
import {
  create_movement_library,
  save_review,
} from "../src/pages/games/population/PopulationApi.js";

const person = {
  id: "W5-N1a",
  world: 5,
  place: { number: 5, order: 1 },
  genes: { age: 0.7, "hair.style": "fern" },
};
const population = {
  individuals: [
    person,
    { ...person, id: "W5-N2b", place: { number: 5, order: 4 } },
    { ...person, id: "W10-N1a", place: { number: 10, order: 1 } },
    { ...person, id: "W9-N1a", world: 9, place: { number: 9, order: 1 } },
  ],
  edits: {
    "W5-N2b": {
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

const LABELS = { torch: "Torch", world: "World" };
const tree = (show) =>
  build_population_tree(population, LABELS, show, ({ id }) => id).map(
    (torch) => [
      torch.title,
      torch.children.map((world) => [
        world.key,
        world.children.map(({ key }) => key),
      ]),
    ],
  );

test("the tree is Torch / World / docent, in the order of play while nobody has a rank", () => {
  assert.deepEqual(tree("all"), [
    [
      "Torch 5",
      [
        ["world:5", ["W5-N1a", "W5-N2b"]],
        ["world:10", ["W10-N1a"]],
      ],
    ],
    ["Torch 9", [["world:9", ["W9-N1a"]]]],
  ]);
  assert.deepEqual(tree("approved"), [["Torch 5", [["world:5", ["W5-N2b"]]]]]);
  assert.deepEqual(tree("revise"), []);
});

test("in every world docents are listed and shown from youngest to oldest", () => {
  const person = (id, number, order, rank) => ({
      id,
      world: 1,
      rank,
      place: { number, order },
    }),
    ranked = {
      individuals: [
        person("W4-N1a", 4, 1, 3),
        person("W4-I1", 4, 6, 27),
        person("W4-D1", 4, 5, 2),
        person("W2-D1", 2, 1, 1),
      ],
    },
    ids = (list) => list.map(({ id }) => id);
  assert.deepEqual(
    ids(resolve_population_selection(ranked, "world:4").people),
    ["W4-D1", "W4-N1a", "W4-I1"],
  );
  assert.deepEqual(
    build_population_tree(
      ranked,
      LABELS,
      "all",
      ({ id }) => id,
    )[0].children[1].children.map(({ key }) => key),
    ["W4-D1", "W4-N1a", "W4-I1"],
  );
});

test("a folder stands for its whole team, a leaf for one docent", () => {
  const at = (key) => resolve_population_selection(population, key);
  const ids = (key) => at(key).people.map(({ id }) => id);
  assert.deepEqual(ids("world:5"), ["W5-N1a", "W5-N2b"]);
  assert.deepEqual(ids("torch:5"), ["W5-N1a", "W5-N2b", "W10-N1a"]);
  assert.deepEqual(ids("W10-N1a"), ["W10-N1a"]);
  assert.deepEqual(population_ancestors(at("W10-N1a")), [
    "torch:5",
    "world:10",
  ]);
  assert.deepEqual(population_ancestors(at("world:10")), ["torch:5"]);
  assert.deepEqual(population_ancestors(at("torch:5")), []);
  for (const wrong of [undefined, "docent-w05-01", "world:4"])
    assert.equal(at(wrong).key, "world:5", "the first team there is");
});

test("verdicts are counted for everyone, or for one team", () => {
  assert.deepEqual(review_counts(population), {
    approved: 1,
    revise: 0,
    open: 3,
  });
  const { people } = resolve_population_selection(population, "world:10");
  assert.deepEqual(review_counts(population, people), {
    approved: 0,
    revise: 0,
    open: 1,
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
      "/api/asset/environment-catalog/populations/docent/individuals/W5-N1a",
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
