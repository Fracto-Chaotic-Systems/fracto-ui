// An emblem's destination in the shape the Study components expect of a stored
// bailiwick: id, pattern, core point and display window.
export const emblem_destination = (layout, number, emblem) => ({
  id: `layout:${layout.world}/${number}/${emblem.label}`,
  name: emblem.name,
  pattern: number,
  core_point: { x: emblem.core.x, y: emblem.core.y },
  display_settings: {
    focal_point: { x: emblem.view.x, y: emblem.view.y },
    scope: emblem.view.scope,
  },
});
