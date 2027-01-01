import assert from "node:assert/strict";
import test from "node:test";
import { WORLD_LAYOUTS } from "@fracto/sdk/game/WorldLayouts.js";
import {
  emblem_position,
  emblem_shape,
  is_reflection,
  layout_room_count,
  layout_view,
  passage_sides,
  path_stairs,
  plan_metres,
  plan_point,
  ring_window,
  stands_on_axis,
  step_off_radius,
  tier_outer_radius,
} from "../src/pages/games/layouts/LayoutGeometry.js";
import { build_tree_items } from "../src/utils/ui/CoolTreeItems.js";
import { emblem_destination } from "../src/pages/games/layouts/LayoutEmblemDestination.js";
import {
  DEFAULT_LAYOUT_SELECTION,
  build_layouts_tree,
  emblem_key,
  find_layout,
  resolve_layout_selection,
  ring_emblems_in_order,
  ring_key,
  selection_ancestors,
  torch_key,
} from "../src/pages/games/layouts/LayoutsTree.js";

const LABELS = { torch: "Torch", world: "World" };
const resolve = (key) => resolve_layout_selection(WORLD_LAYOUTS, key);

test("the tree is Torch / World (ring) / Emblem", () => {
  const tree = build_layouts_tree(WORLD_LAYOUTS, LABELS);
  assert.deepEqual(
    tree.map((node) => node.title),
    [1, 3, 5, 7, 9, 11, 13, 15].map((torch) => `Torch ${torch}`),
  );
  const five = tree.find((node) => node.key === torch_key(5));
  assert.deepEqual(
    five.children.map((node) => node.title),
    ["World 5", "World 10"],
  );
  const ring = find_layout(WORLD_LAYOUTS, 5).rings[0];
  assert.equal(five.children[0].children.length, ring.emblems.length);
  assert.equal(five.children[0].children[0].key, emblem_key(5, 5, "N1a"));
  const one = tree[0].children[0];
  assert.equal(one.title, "World 1");
  assert.deepEqual(
    one.children,
    [],
    "world 1 has no ring, so nothing below it",
  );
});

test("the tree control keeps torches, worlds and emblems in their order", () => {
  const { items, root_item } = build_tree_items(
    build_layouts_tree(WORLD_LAYOUTS, LABELS),
    false,
  );
  assert.deepEqual(
    items[root_item].children,
    [1, 3, 5, 7, 9, 11, 13, 15].map(torch_key),
  );
  assert.deepEqual(
    items[torch_key(1)].children,
    [1, 2, 4, 8, 16].map((number) => ring_key(1, number)),
  );
  for (const layout of WORLD_LAYOUTS)
    for (const ring of layout.rings)
      assert.deepEqual(
        items[ring_key(layout.world, ring.number)].children,
        ring_emblems_in_order(ring).map((emblem) =>
          emblem_key(layout.world, ring.number, emblem.label),
        ),
        `world ${ring.number}: emblems in order of access`,
      );
});

test("a selection key resolves to a torch, a ring or an emblem", () => {
  assert.equal(DEFAULT_LAYOUT_SELECTION, "torch:1");
  assert.equal(resolve("torch:13").kind, "torch");
  assert.equal(resolve("torch:13").layout.world, 13);
  const ring = resolve("ring:5/10");
  assert.deepEqual(
    [ring.kind, ring.number, ring.ring.number],
    ["ring", 10, 10],
  );
  const emblem = resolve("emblem:5/10/N1b");
  assert.equal(emblem.kind, "emblem");
  assert.equal(emblem.emblem.code, "W10-N1b");
  assert.equal(emblem.key, "emblem:5/10/N1b");
  assert.equal(resolve("emblem:5/10/N1'").key, emblem.key, "remembered label");
  assert.equal(resolve("emblem:5/10/N1").key, "emblem:5/10/N1a");
  assert.deepEqual(selection_ancestors(emblem), ["torch:5", "ring:5/10"]);
  assert.deepEqual(selection_ancestors(ring), ["torch:5"]);
  assert.deepEqual(selection_ancestors(resolve("torch:5")), []);
  const disk = resolve("ring:1/1");
  assert.deepEqual([disk.kind, disk.ring], ["ring", null]);
});

test("an unusable selection resolves as far as it can, torch 1 at the least", () => {
  assert.equal(resolve(undefined).key, "torch:1");
  assert.equal(resolve("nonsense").key, "torch:1");
  assert.equal(resolve("torch:4").key, "torch:1");
  assert.equal(resolve("world:13").key, "torch:13", "the earlier key form");
  assert.equal(resolve("ring:5/6").key, "torch:5");
  assert.equal(resolve("emblem:5/10/Z9").key, "ring:5/10");
});

test("an emblem's destination carries its core point and window; a reflection is mirrored", () => {
  const layout = find_layout(WORLD_LAYOUTS, 5);
  const ring = layout.rings[0];
  const first = ring.emblems.find((emblem) => emblem.label === "N1a");
  const mirror = ring.emblems.find((emblem) => emblem.label === "N1b");
  const a = emblem_destination(layout, 5, first);
  const b = emblem_destination(layout, 5, mirror);
  assert.equal(a.pattern, 5);
  assert.ok(a.core_point.y > 0);
  assert.equal(b.core_point.y, -a.core_point.y);
  assert.equal(b.core_point.x, a.core_point.x);
  assert.equal(
    b.display_settings.focal_point.y,
    -a.display_settings.focal_point.y,
  );
  assert.deepEqual([a.id, b.id], ["W5-N1a", "W5-N1b"]);
  for (const world of WORLD_LAYOUTS)
    for (const each of world.rings)
      for (const emblem of each.emblems) {
        const { display_settings } = emblem_destination(
          world,
          each.number,
          emblem,
        );
        assert.ok(display_settings.scope > 0);
        assert.ok(Number.isFinite(display_settings.focal_point.x));
      }
});

test("the working scale puts the Torch 15 room between 6 and 7 metres across", () => {
  const layout = find_layout(WORLD_LAYOUTS, 15);
  const across = plan_metres(layout, 2 * layout.plan.wall);
  assert.ok(across >= 6 && across <= 7, `${across} m`);
  for (const each of WORLD_LAYOUTS)
    assert.equal(each.plan.metres_per_unit, layout.plan.metres_per_unit);
});

test("at human scale a person can use the aisles, paths, steps and doorway", () => {
  for (const layout of WORLD_LAYOUTS) {
    const { plan } = layout;
    const metres = (units) => plan_metres(layout, units);
    assert.ok(metres(plan.aisle) >= 1.0, "east aisle");
    assert.ok(metres(plan.west_aisle_width) >= 0.85, "west aisle");
    // Made for docents, 1.22 to 1.37 m tall, and not for people.
    assert.ok(plan.door.width_m >= 0.7 && plan.door.height_m >= 1.6);
    assert.ok(plan.door.height_m < 1.75);
    assert.ok(
      Math.abs(metres(2 * plan.door.half_width) - plan.door.width_m) < 0.01,
    );
    assert.ok(plan.riser_m >= 0.08 && plan.riser_m <= 0.12);
    assert.ok(metres(2 * plan.disk) >= 1.0);
    assert.ok(metres(plan.floor) >= metres(plan.disk) + 1.0);
    layout.rings.forEach((ring, index) => {
      if (ring.walkway) {
        assert.ok(metres(ring.walkway.width) >= 0.7);
        assert.ok(
          Math.abs(ring.walkway.radius - ring.walkway.width / 2 - ring.riser) <
            0.2,
          "the walking path runs to the edge of its tier",
        );
      }
      assert.ok(
        Math.abs(ring.elevation_m - index * plan.riser_m) < 1e-9,
        "the innermost ring is on the floor, then one step up per tier",
      );
    });
  }
});

test("a ring alone is framed by its own radius", () => {
  const layout = find_layout(WORLD_LAYOUTS, 5);
  const [left, top, size] = ring_window(layout, layout.rings[0]);
  const { center } = layout_view(layout);
  assert.equal(left, top);
  assert.ok(Math.abs(left + size / 2 - center) < 1e-9);
  assert.ok(size / 2 < layout.plan.wall);
  assert.ok(size / 2 > layout.rings[0].radius);
});

const PERSONAL = WORLD_LAYOUTS[0].plan.personal;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

test("every pedestal keeps its personal space from its neighbours, its step and the wall", () => {
  for (const layout of WORLD_LAYOUTS) {
    const placed = layout.rings.flatMap((ring) =>
      ring.emblems.map((emblem) => ({
        ring,
        emblem,
        at: emblem_position(layout, ring, emblem),
      })),
    );
    for (const one of placed) {
      for (const other of placed) {
        if (one === other) continue;
        const inline_pair =
          one.emblem.side === "axis" && other.emblem.side === "axis";
        const least = inline_pair ? layout.plan.inline_gap : 2 * PERSONAL;
        assert.ok(
          distance(one.at, other.at) >= least - 0.2,
          `world ${layout.world}: ${one.emblem.label} and ${other.emblem.label}`,
        );
      }
    }
    layout.rings.forEach((ring, index) => {
      if (index) assert.ok(ring.riser <= ring.radius - PERSONAL + 0.2);
      else assert.equal(ring.riser, null, "no step round the disk's carpet");
      assert.ok(layout.plan.floor <= ring.radius - PERSONAL + 0.2);
      assert.ok(
        tier_outer_radius(layout, index) >= ring.radius + PERSONAL - 0.2,
      );
      assert.equal(ring.tier, index + 1, "each ring is one tier higher");
    });
    assert.ok(layout.plan.wall < layout_view(layout).center);
  }
});

test("a ring is as large as its own emblems need, not a common size", () => {
  const radius = (world) => find_layout(WORLD_LAYOUTS, world).rings[0].radius;
  assert.ok(radius(13) > radius(15), "sixteen pedestals need more than twelve");
  assert.ok(radius(15) > radius(9));
});

test("the doorway is in the wall, beyond every ring, with eight torches on the wall", () => {
  for (const layout of WORLD_LAYOUTS) {
    const { plan } = layout;
    const jamb = plan_point(layout, plan.wall, plan.door.half_angle);
    const { center } = layout_view(layout);
    assert.ok(Math.abs(center - jamb.y - plan.door.half_width) < 0.5);
    assert.ok(plan.wall > layout.rings.at(-1).radius);
    assert.deepEqual(
      plan.torches.map((torch) => torch.number),
      [1, 3, 5, 7, 9, 11, 13, 15],
    );
  }
});

test("outer rings have a walking path that reaches the aisle; the aisle stays clear", () => {
  for (const layout of WORLD_LAYOUTS) {
    const { center } = layout_view(layout);
    layout.rings.forEach((ring, index) => {
      const pairs = ring.emblems.filter((emblem) => emblem.side !== "axis");
      assert.equal(Boolean(ring.walkway), index > 0);
      if (ring.walkway) {
        const start = plan_point(
          layout,
          ring.walkway.radius,
          ring.walkway.from,
        );
        assert.ok(Math.abs(center - start.y - layout.plan.aisle / 2) < 0.5);
        const end = plan_point(layout, ring.walkway.radius, ring.walkway.to);
        assert.ok(
          Math.abs(center - end.y - layout.plan.west_aisle_width / 2) < 0.5 &&
            end.x < center,
          "the path reaches the west aisle as it does the east",
        );
        assert.ok(
          ring.walkway.radius - ring.walkway.width / 2 >= ring.riser - 0.2,
        );
        assert.equal(step_off_radius(layout, ring), ring.walkway.radius);
      } else {
        assert.equal(step_off_radius(layout, ring), layout.plan.floor);
      }
      for (const emblem of pairs) {
        const at = emblem_position(layout, ring, emblem);
        assert.ok(
          Math.abs(at.y - center) >= layout.plan.aisle / 2 + PERSONAL - 0.2,
        );
      }
    });
  }
});

test("a mirrored pair is drawn symmetrically about the axis", () => {
  const layout = find_layout(WORLD_LAYOUTS, 5);
  const ring = layout.rings[0];
  const { center } = layout_view(layout);
  const first = ring.emblems.find(
    (emblem) => emblem.mirror && !is_reflection(emblem),
  );
  const mirror = ring.emblems.find((emblem) => emblem.label === first.mirror);
  const a = emblem_position(layout, ring, first);
  const b = emblem_position(layout, ring, mirror);
  assert.ok(Math.abs(a.x - b.x) < 1e-9);
  assert.ok(Math.abs(a.y + b.y - 2 * center) < 1e-9);
  assert.ok(a.y < center, "the positive-i form is in the upper half");
  assert.ok(is_reflection(mirror));
});

test("inline emblems close the order at the west: one on the axis, two as a closer pair", () => {
  for (const layout of WORLD_LAYOUTS) {
    const { center } = layout_view(layout);
    for (const ring of layout.rings) {
      const inline = ring.emblems.filter((emblem) => emblem.side === "axis");
      if (!inline.length) continue;
      const places = inline.map((emblem) =>
        emblem_position(layout, ring, emblem),
      );
      for (const place of places) assert.ok(place.x < center);
      if (inline.length === 1) {
        assert.ok(stands_on_axis(inline[0]));
        assert.ok(Math.abs(places[0].y - center) < 1e-6);
      } else {
        assert.equal(inline.length, 2);
        assert.ok(Math.abs(places[0].x - places[1].x) < 0.05);
        assert.ok(
          Math.abs(places[1].y - places[0].y - layout.plan.inline_gap) < 0.1,
          "the pair straddles the axis, with the aisle between",
        );
        const metres = (units) => plan_metres(layout, units);
        assert.ok(
          Math.abs(
            metres(layout.plan.inline_gap - layout.plan.west_aisle_width) - 0.5,
          ) < 0.01,
          "the aisle passes between two pedestals of half a metre",
        );
      }
      const last = Math.max(...ring.emblems.map((emblem) => emblem.order));
      assert.equal(inline.at(-1).order, last);
      assert.equal(emblem_shape(inline[0]), "square");
    }
  }
});

test("rooms with outer rings have a west aisle to match the east", () => {
  for (const layout of WORLD_LAYOUTS) {
    const outer = layout.rings.length > 1;
    assert.equal(Boolean(layout.plan.west_aisle), outer);
    if (!outer) continue;
    const path = layout.rings.at(-1).walkway;
    assert.ok(layout.plan.west_aisle >= path.radius + path.width / 2 - 0.2);
    assert.ok(layout.plan.west_aisle < layout.plan.wall);
  }
});

test("the door is level with the centre floor, and the way to it is cut through the tiers", () => {
  for (const layout of WORLD_LAYOUTS) {
    const { center } = layout_view(layout);
    assert.equal(layout.plan.door.elevation_m, 0);
    const sides = passage_sides(layout);
    assert.equal(sides.length, layout.rings.length > 1 ? 2 : 0);
    for (const [from, to] of sides) {
      assert.ok(Math.abs(from.y - to.y) < 1e-9, "along the axis");
      assert.ok(
        Math.abs(Math.abs(from.y - center) - layout.plan.aisle / 2) < 0.1,
        "as wide as the aisle",
      );
      const reach = Math.hypot(from.x - center, from.y - center);
      assert.ok(Math.abs(reach - layout.rings[1].riser) < 1e-6);
    }
  }
});

test("world 1 has no ring for 1: the central disk stands for it", () => {
  const layout = find_layout(WORLD_LAYOUTS, 1);
  assert.deepEqual(layout.numbers, [1, 2, 4, 8, 16]);
  assert.deepEqual(
    layout.rings.map((ring) => ring.number),
    [2, 4, 8, 16],
  );
});

test("room counts include the home base, which has no ring", () => {
  assert.equal(layout_room_count(find_layout(WORLD_LAYOUTS, 1)), 34);
  assert.equal(layout_room_count(find_layout(WORLD_LAYOUTS, 9)), 11);
});

test("a path more than one step above the way to the door has its stairs drawn, a tread for each further step", () => {
  for (const layout of WORLD_LAYOUTS) {
    const stairs = path_stairs(layout);
    assert.equal(stairs.length, 2 * Math.max(0, layout.rings.length - 2));
    const { center } = layout_view(layout);
    for (const { number, side, lines } of stairs) {
      const { tier } = layout.rings.find((ring) => ring.number === number);
      assert.equal(lines.length, tier - 2);
      lines.forEach(([from, to], i) => {
        const off =
          layout.plan.passage.half_width +
          ((i + 1) * layout.plan.stair_tread_m) / layout.plan.metres_per_unit;
        for (const { y } of [from, to])
          assert.ok(Math.abs(side * (center - y) - off) < 0.2);
      });
    }
  }
});
