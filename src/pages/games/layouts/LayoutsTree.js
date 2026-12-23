// Tree of plan layouts: one root entry per torch world. Plans for side rooms and
// challenge areas will hang below each world when they exist.

export const layout_world_key = (world) => `world:${world}`;

export const layout_world_from_key = (key) => {
  const match = /^world:(\d+)$/.exec(String(key));
  return match ? Number(match[1]) : null;
};

// `world_label` is the display word for "World"; `layouts` is WORLD_LAYOUTS.
export function build_layouts_tree(layouts, world_label) {
  return layouts.map((layout) => ({
    key: layout_world_key(layout.world),
    title: `${world_label} ${layout.world}`,
    isLeaf: true,
    metadata: { world: layout.world },
  }));
}

export const default_layout_world = (layouts) => layouts[0]?.world ?? null;

// The world to show for a stored tree key; the default when the key is missing,
// malformed or names a world that no longer has a layout.
export const layout_world_for_selection = (layouts, key) => {
  const world = layout_world_from_key(key);
  return layouts.some((layout) => layout.world === world)
    ? world
    : default_layout_world(layouts);
};

export const find_layout = (layouts, world) =>
  layouts.find((layout) => layout.world === world) ?? null;
