/**
 * Movements laid over one another (ADR-0036). A layer holds only the joints and values it needs: a
 * raised arm, say. What it is laid over, `over` in its file or whatever is asked for, goes on beneath it at its own pace, and
 * nothing of it is copied, so that a change there shows here at once. A layer can lie on another layer.
 */

/** A layer on a movement: played like any other. */
export const lay_over = (layer, base) => ({
  ...layer,
  base,
  ...(base.stage ? { stage: base.stage } : {}), // where one stands to be looked at
  clings: !!(base.cycle || base.clings), // the ends of the sash, to the skirt
});

/** The movement at the bottom of all layers. */
export const ground_of = (movement) =>
  movement?.base ? ground_of(movement.base) : movement;

/**
 * `open(name)` gives a movement as its file has it; the result gives it ready to play, with
 * what it lies on, `under` instead of the file's own if it is a layer at all.
 */
export function stack_movements(open) {
  const known = new Map();
  const stack = async (name, under, above) => {
    if (above.includes(name)) throw new Error("movement_lies_on_itself");
    const movement = await open(name);
    if (!movement.over) return movement;
    const next = await open(movement.over),
      base = await stack(
        next.over ? movement.over : (under ?? movement.over),
        under,
        [...above, name],
      );
    return lay_over(movement, base);
  };
  return (name, under = null) => {
    const key = `${name} ${under ?? ""}`;
    if (!known.has(key)) {
      const made = stack(name, under, []);
      made.catch(() => known.delete(key)); // so that it can be tried again
      known.set(key, made);
    }
    return known.get(key);
  };
}
