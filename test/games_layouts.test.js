import assert from "node:assert/strict";
import test from "node:test";
import { WORLD_LAYOUTS } from "@fracto/sdk/game/WorldLayouts.js";
import {
  aisle_islands,
  aisle_steps,
  emblem_position,
  emblem_shape,
  is_reflection,
  layout_room_count,
  layout_view,
  plan_point,
  stands_on_axis,
  step_off_radius,
  tier_outer_radius,
} from "../src/pages/games/layouts/LayoutGeometry.js";
import { build_tree_items } from "../src/utils/ui/CoolTreeItems.js";
import {
  build_layouts_tree,
  default_layout_world,
  find_layout,
  layout_world_for_selection,
  layout_world_from_key,
  layout_world_key,
} from "../src/pages/games/layouts/LayoutsTree.js";

test("the tree lists the eight torch worlds and selects world 1 by default", () => {
  const tree = build_layouts_tree(WORLD_LAYOUTS, "World");
  assert.deepEqual(
    tree.map((node) => node.title),
    [1, 3, 5, 7, 9, 11, 13, 15].map((world) => `World ${world}`),
  );
  assert.equal(default_layout_world(WORLD_LAYOUTS), 1);
  assert.equal(layout_world_from_key(layout_world_key(7)), 7);
  assert.equal(layout_world_from_key("folder:7"), null);
  assert.equal(find_layout(WORLD_LAYOUTS, 5).rings[0].number, 5);
  assert.equal(find_layout(WORLD_LAYOUTS, 5).rings[0].tier, 1);
  assert.equal(find_layout(WORLD_LAYOUTS, 4), null);
});

test("a stored selection is restored, and anything unusable falls back to world 1", () => {
  assert.equal(layout_world_for_selection(WORLD_LAYOUTS, "world:13"), 13);
  assert.equal(layout_world_for_selection(WORLD_LAYOUTS, "world:4"), 1);
  assert.equal(layout_world_for_selection(WORLD_LAYOUTS, undefined), 1);
  assert.equal(layout_world_for_selection(WORLD_LAYOUTS, "nonsense"), 1);
});

test("the tree control keeps the worlds in numerical order", () => {
  const { items, root_item } = build_tree_items(
    build_layouts_tree(WORLD_LAYOUTS, "World"),
    false,
  );
  assert.deepEqual(
    items[root_item].children,
    [1, 3, 5, 7, 9, 11, 13, 15].map(layout_world_key),
  );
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
      assert.ok(ring.riser <= ring.radius - PERSONAL + 0.2);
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
        assert.ok(
          Math.abs(ring.walkway.to - (180 - ring.walkway.from)) < 0.02,
          "the path reaches the west aisle as it does the east",
        );
        assert.ok(
          ring.walkway.radius - ring.walkway.width / 2 >= ring.riser - 0.2,
        );
        assert.equal(step_off_radius(ring), ring.walkway.radius);
      } else {
        assert.equal(step_off_radius(ring), ring.riser);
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
        assert.ok(layout.plan.inline_gap < 2 * PERSONAL);
      }
      const last = Math.max(...ring.emblems.map((emblem) => emblem.order));
      assert.equal(inline.at(-1).order, last);
      assert.equal(emblem_shape(inline[0]), "square");
    }
  }
});

test("rooms with outer rings have a west aisle to match the east; it widens round a lone pedestal", () => {
  for (const layout of WORLD_LAYOUTS) {
    const outer = layout.rings.length > 1;
    assert.equal(Boolean(layout.plan.west_aisle), outer);
    if (!outer) {
      assert.deepEqual(aisle_islands(layout), []);
      continue;
    }
    const path = layout.rings.at(-1).walkway;
    assert.ok(layout.plan.west_aisle >= path.radius + path.width / 2 - 0.2);
    assert.ok(layout.plan.west_aisle < layout.plan.wall);
    assert.ok(aisle_steps(layout).some((step) => step.side === -1));
  }
  assert.deepEqual(
    aisle_islands(find_layout(WORLD_LAYOUTS, 3)).map((ring) => ring.number),
    [3, 6],
  );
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
