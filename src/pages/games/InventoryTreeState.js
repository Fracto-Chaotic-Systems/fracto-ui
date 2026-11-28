// Remembered open/closed folders of the catalog trees, one list of closed
// folder keys per catalog category. Folders are open unless closed by the user,
// so new folders appear open. Stored as one browser-local setting.
export const INVENTORY_TREE_STATE_DEFAULT = Object.freeze({
  schema_version: 1,
  collapsed: {},
});
const KEY_LIMIT = 500;
const valid_keys = (keys) =>
  Array.isArray(keys)
    ? [
        ...new Set(
          keys.filter(
            (key) => typeof key === "string" && key.length > 0 && key.length <= 600,
          ),
        ),
      ].slice(0, KEY_LIMIT)
    : [];
const valid_state = (state) =>
  state?.schema_version === 1 &&
  state.collapsed &&
  typeof state.collapsed === "object" &&
  !Array.isArray(state.collapsed)
    ? state
    : INVENTORY_TREE_STATE_DEFAULT;

/** Closed folder keys remembered for one category's tree. */
export const inventory_tree_collapsed = (state, category) =>
  valid_keys(valid_state(state).collapsed[category]);

/** The setting with one category's closed folder keys replaced. */
export function with_inventory_tree_collapsed(state, category, keys) {
  const current = valid_state(state);
  return {
    schema_version: 1,
    collapsed: { ...current.collapsed, [category]: valid_keys(keys) },
  };
}
