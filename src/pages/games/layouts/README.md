# layouts

Modules behind the Games "layouts" page (`../GamesLayouts.jsx`, title "plan layouts"):
plan views of the torch rooms, one per torch world.

The layouts are not authored here. They are generated in the root repository by
`game/worlds/build_manifest.py` from `game/worlds/selection.json` and reach the UI as data
through `@fracto/sdk/game/WorldLayouts.js`. To change a layout, change the selection and run
the script; design notes are in the root `game/` folder (`game/worlds/README.md`,
`game/experiences/torch-room/STATE.md`).

| File                | Purpose                                                                                                                                                                                                                                                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LayoutsTree.js`    | Pure. Builds the tree: one root entry per torch world (1, 3 … 15), with key helpers and the default selection (world 1). Plans for side rooms and challenge areas will be added as children.                                                                                                      |
| `LayoutGeometry.js` | Pure. Places things on the page from the sizes that come with a layout: page size, points and arcs, emblem positions (0° = door at the east, positive = positive-i side), tier edges, the steps each aisle climbs, the pedestals standing in the west aisle, where a docent steps off to, shape by kind, reflection test and room count. It holds no sizing rule: radii, risers, paths, wall and doorway are worked out per world by the root generator. |
| `LayoutDiagram.jsx` | Draws one world as SVG: tiers (shaded, a double line at each step), the wall with the doorway (straight lintel) and the arc of eight numbered torches on the wall, the east and west aisles (the west one widening round a pedestal that stands alone on the axis) and the outer rings' walking paths, a dotted step-off from each pedestal, a ring per number in the world's pattern colour, emblems as circle (node), diamond (freeform) or square (inline) with white fill for reflections, and the transport disk. Tooltips give an emblem's name, order of play and magnitude. `LayoutLegend` is the key, rendered outside the drawing so it keeps one size for every room. |

The selected tree entry is the display setting `games/layouts_selection`
(`KEY_GAMES_LAYOUTS_SELECTION` in `src/settings/GamesSettings.jsx`), stored per browser as a tree
key (`world:<number>`). World 1 is only the first-visit default; a stored key that no longer names
a layout falls back to it. The tree control sorts labels numerically, so the worlds read 1, 3 … 15.

Tests: `test/games_layouts.test.js` (tree, stored selection, sort order and geometry).
