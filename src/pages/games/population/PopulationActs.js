import { sorted_signs } from "../pose/Signs.js";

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

export const SIGN = "sign:"; // what is chosen to play: "hop", or "sign:yes"

/**
 * The signs of the vocabulary that have been made, as groups like those of the vocabulary:
 * { title, names, groups, labels }, or null if there are none.
 */
export function sign_groups(signs, title) {
  const made = Object.fromEntries(
    Object.entries(signs).filter(([, { pose }]) => pose),
  );
  if (!Object.keys(made).length) return null;
  const listed = (group) => ({
    title: group.name,
    names: group.signs.map(([id]) => SIGN + id),
    groups: group.groups.map(listed),
  });
  return {
    ...listed(sorted_signs(made)),
    title,
    labels: Object.fromEntries(
      Object.entries(made).map(([id, { meaning }]) => [SIGN + id, meaning]),
    ),
  };
}

/** The same in one row, for a list that cannot hold groups in groups: [{ title, names }], "Signs / talk / nothing to offer". */
export const flat_groups = ({ title, names, groups = [] }) => [
  ...(names.length ? [{ title, names }] : []),
  ...groups.flatMap((group) =>
    flat_groups({ ...group, title: `${title} / ${group.title}` }),
  ),
];

/** Movements without those that are a sign, whole: the sign says what they are, and is listed instead. */
export function without_signs({ names, ...acts }, signs) {
  const whole = new Set(
    Object.values(signs)
      .filter(({ pose }) => pose && !pose.positions.length)
      .map(({ pose }) => pose.movement),
  );
  return { ...acts, names: names.filter((name) => !whole.has(name)) };
}

/** As it is read: "look_left" is "look left", and the sign "to-attend" is "to attend". */
export const act_label = (name) => name.replaceAll(/[_-]/g, " ");
