/**
 * What docents can be told to do, sorted for the panel: `names` in order, `groups` as the species
 * lists them. The last group, without a title, holds what is in none of them.
 */
export function act_groups({ names, groups = [] }) {
  const left = new Set(names),
    sorted = groups
      .map(({ title, names: own }) => ({
        title,
        names: own.filter((name) => left.delete(name)),
      }))
      .filter((group) => group.names.length);
  return left.size ? [...sorted, { title: null, names: [...left] }] : sorted;
}

/** As it is read: "look_left" is "look left". */
export const act_label = (name) => name.replaceAll("_", " ");
