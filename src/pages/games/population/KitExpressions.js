/**
 * Expressions of the face, by name (root ADR-0036). `movements/expressions.json` says once what a smile is; a movement
 * only says when and how much of it is worn (`expressions`: a row of amounts, 0 to 1, for each name). Nothing is
 * copied: a change of an expression shows at once in every movement and script that wears it.
 *
 *   from     other expressions this one is made from: { name: how much } or { name: { left, right } }
 *   values   face shapes, 0 to 1; they count instead of what comes from the others
 */
export const EXPRESSIONS_SCHEMA = "fracto-expressions/1";

/** Two that work on the same shape: both show, and together never more than all of it. */
export const joined = (a, b) => a + b * (1 - a);

/**
 * The same shape in a movement and in what is laid over it: the stronger counts. A docent that smiles
 * as it stands and greets with a smile does not smile twice.
 */
export const stronger = (a, b) => Math.max(a, b);

const share_of = (much, value) => {
  if (typeof much === "number") return much;
  if (value.endsWith("Left")) return much.left;
  if (value.endsWith("Right")) return much.right;
  return (much.left + much.right) / 2;
};

/** From the file: for every name its face shapes, [[value, amount]]. */
export function open_expressions(doc) {
  if (doc?.schema !== EXPRESSIONS_SCHEMA) throw new Error("expressions_schema");
  const made = new Map();
  const make = (name, above) => {
    if (above.includes(name)) throw new Error("expression_is_made_from_itself");
    if (made.has(name)) return made.get(name);
    const given = doc.expressions[name];
    if (!given) throw new Error("expression_not_found");
    const values = {};
    for (const [other, much] of Object.entries(given.from ?? {}))
      for (const [value, amount] of make(other, [...above, name]))
        values[value] = joined(
          values[value] ?? 0,
          amount * share_of(much, value),
        );
    const list = Object.entries({ ...values, ...given.values }).filter(
      ([, amount]) => amount > 0,
    );
    made.set(name, list);
    return list;
  };
  for (const name of Object.keys(doc.expressions)) make(name, []);
  return made;
}

/** A movement's own values with those of the expressions it wears: `worn`, [[name, amounts frame by frame]]. */
export function wear(values, worn, expressions) {
  const all = new Map(values);
  for (const [name, much] of worn) {
    const expression = expressions?.get(name);
    if (!expression) throw new Error("expression_not_found");
    for (const [value, amount] of expression) {
      const own = all.get(value);
      all.set(
        value,
        Float32Array.from(much, (by, f) => joined(own?.[f] ?? 0, amount * by)),
      );
    }
  }
  return [...all];
}
