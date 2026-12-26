// Tree of docents: Torch / World (one ring of the torch room) / docent, like the tree of
// plan layouts. A folder stands for a team, which is shown together. Selection keys:
//   torch:<torch>     everyone of a torch room
//   world:<number>    the team of one world
//   <room code>       one docent, "W5-N2b"
import { review_of } from "./PopulationReview.js";

export const torch_key = (torch) => `torch:${torch}`;
export const world_key = (number) => `world:${number}`;

// in a world from the youngest docent, at the largest emblem, to the oldest (ADR-0033)
const rank_of = (person) => person.rank ?? person.place.order;
const by_rank = (a, b) =>
  a.place.number - b.place.number || rank_of(a) - rank_of(b);
const group = (people, get) => {
  const out = new Map();
  for (const person of people) {
    const key = get(person);
    if (!out.has(key)) out.set(key, []);
    out.get(key).push(person);
  }
  return [...out].sort(([a], [b]) => a - b);
};

/**
 * `labels`: display words { torch, world }. `show`: "all", or only the docents with this
 * verdict ("open" for none yet). `title(person)` gives a docent's line in the tree.
 */
export function build_population_tree(population, labels, show, title) {
  const people = population.individuals
    .filter(
      ({ id }) =>
        show === "all" ||
        show === (review_of(population, id).verdict ?? "open"),
    )
    .sort(by_rank);
  return group(people, (person) => person.world).map(([torch, room]) => ({
    key: torch_key(torch),
    title: `${labels.torch} ${torch}`,
    isLeaf: false,
    children: group(room, (person) => person.place.number).map(
      ([number, team]) => ({
        key: world_key(number),
        title: `${labels.world} ${number}`,
        isLeaf: false,
        children: team.map((person) => ({
          key: person.id,
          label: `${rank_of(person)}. ${person.id}`, // sorts and is read aloud
          title: title(person),
          isLeaf: true,
        })),
      }),
    ),
  }));
}

/**
 * What a key points at: { kind: "torch" | "world" | "docent", key, torch, number, people }.
 * `people` are all of the team, whatever the tree leaves out. A key that names nobody
 * gives the first world's team.
 */
export function resolve_population_selection(population, key) {
  const people = [...population.individuals].sort(by_rank);
  const one = people.find(({ id }) => id === key);
  if (one)
    return {
      kind: "docent",
      key,
      torch: one.world,
      number: one.place.number,
      people: [one],
    };
  const [, kind, value] = /^(torch|world):(\d+)$/.exec(String(key)) ?? [];
  const team = people.filter((person) =>
    kind === "torch"
      ? person.world === Number(value)
      : kind === "world" && person.place.number === Number(value),
  );
  if (!team.length)
    return resolve_population_selection(
      population,
      world_key(people[0].place.number),
    );
  return {
    kind,
    key,
    torch: team[0].world,
    number: kind === "world" ? team[0].place.number : null,
    people: team,
  };
}

/** The folders that must be open for a selection to be seen. */
export function population_ancestors({ kind, torch, number }) {
  if (kind === "torch") return [];
  return kind === "world"
    ? [torch_key(torch)]
    : [torch_key(torch), world_key(number)];
}
