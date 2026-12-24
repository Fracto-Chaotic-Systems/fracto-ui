import { world_base } from "./KitGenes.js";

/** What a reviewer has not yet saved, or saved earlier, for one individual. */
export const EMPTY_REVIEW = {
  genes: {},
  verdict: null,
  note: "",
  revision: "none",
};

export const review_of = (population, id) =>
  population.edits[id] ?? EMPTY_REVIEW;

export const with_genes = (person, review) => ({
  ...person,
  genes: { ...person.genes, ...review.genes },
});

const same = (a, b) =>
  a === b ||
  (typeof a === "number" && typeof b === "number" && Math.abs(a - b) < 5e-5);

/** Sets one gene; a gene put back to the individual's own value is no change. */
export function change_gene(person, review, name, value) {
  const genes = { ...review.genes };
  if (value === undefined || same(value, person.genes[name]))
    delete genes[name];
  else genes[name] = value;
  return { ...review, genes };
}

export const is_changed = (a, b) =>
  a.verdict !== b.verdict ||
  a.note.trim() !== b.note.trim() ||
  Object.keys(a.genes).length !== Object.keys(b.genes).length ||
  Object.entries(a.genes).some(([name, value]) => !same(value, b.genes[name]));

/** The list on the left: worlds, each with its docents in the order of play. */
export function worlds_of(population, show = "all") {
  const worlds = new Map();
  for (const person of population.individuals) {
    const verdict = review_of(population, person.id).verdict;
    if (show !== "all" && show !== (verdict ?? "open")) continue;
    if (!worlds.has(person.world)) worlds.set(person.world, []);
    worlds.get(person.world).push(person);
  }
  return [...worlds].map(([world, people]) => ({ world, people }));
}

export const review_counts = (population) =>
  population.individuals.reduce(
    (counts, { id }) => {
      counts[review_of(population, id).verdict ?? "open"] += 1;
      return counts;
    },
    { approved: 0, revise: 0, open: 0 },
  );

/** Genes in their groups, leaving out groups with nothing to set. */
export const gene_groups = (kit) =>
  kit.groups
    .map((title) => ({
      title,
      genes: kit.genes.filter((gene) => gene.group === title),
    }))
    .filter((group) => group.genes.length);

/** A slider step that gives about a hundred positions. */
export function gene_step([low, high]) {
  const power = Math.floor(Math.log10((high - low) / 100) + 1e-9);
  return Number(`1e${power}`);
}

/** A docent is called by the code of its torch room, "W5-N2b". */
export const place_name = ({ id }) => id;
export const pattern_hue = (kit, world) =>
  kit.pattern_hue[world_base(world)] ?? 30;
