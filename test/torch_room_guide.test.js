import assert from "node:assert/strict";
import test from "node:test";
import { torch_room_floor } from "@fracto/sdk/game/TorchRoomShell.js";
import { WORLD_LAYOUTS } from "@fracto/sdk/game/WorldLayouts.js";
import {
  GUIDE,
  create_guided_walk,
  create_room_guide,
  place_before,
} from "../src/pages/games/torchroom/RoomGuide.js";
import { room_paths } from "../src/pages/games/torchroom/RoomPaths.js";
import {
  WALK,
  create_room_walk,
  footing,
} from "../src/pages/games/torchroom/RoomWalk.js";

const FRAME = 1 / 60;
const pedestals_of = ({ plan, rings }) =>
  rings.flatMap(({ radius, emblems }) =>
    emblems.map(({ angle }) => {
      const way = (angle * Math.PI) / 180,
        far = radius * plan.metres_per_unit;
      return { x: far * Math.cos(way), z: -far * Math.sin(way) };
    }),
  );
const room_of = (world) => WORLD_LAYOUTS.find((one) => one.world === world);
function guided(layout) {
  const pedestals = pedestals_of(layout),
    net = room_paths(layout, pedestals),
    guide = create_room_guide(net),
    steps = create_room_walk(layout, { eyes: 1.15, pedestals }),
    walk = create_guided_walk(steps, guide);
  return { ...net, guide, steps, walk, pedestals };
}
/** Goes on until one stands. */
function arrive({ guide, walk }, look = () => {}) {
  for (let i = 0; guide.travelling(); i++) {
    assert.ok(i < 6000, "arrives");
    walk.step({}, FRAME);
    look(walk.now());
  }
}
const named = (walk, kind, side) =>
  walk
    .arrows()
    .filter((one) => one.kind === kind && (!side || one.side === side));

test("the ways are on the carpet, clear of every pedestal, and lead to all levels and the door", () => {
  for (const layout of WORLD_LAYOUTS) {
    const pedestals = pedestals_of(layout),
      { stops, ways } = room_paths(layout, pedestals),
      name = `torch room ${layout.world}`;
    for (const list of ways.values())
      for (const { points, to } of list) {
        assert.ok(stops.has(to));
        for (const [x, z] of points) {
          assert.ok(footing(layout, x, z), `${name}: ${x} ${z}`);
          for (const one of pedestals)
            assert.ok(
              Math.hypot(x - one.x, z - one.z) >= WALK.pedestal,
              `${name}: pedestal at ${x} ${z}`,
            );
        }
        points.slice(1).forEach((p, i) => {
          const before = points[i];
          assert.ok(Math.hypot(p[0] - before[0], p[1] - before[1]) < 0.25);
        });
      }
    const seen = new Set(["centre"]);
    for (const id of seen) for (const { to } of ways.get(id)) seen.add(to);
    assert.equal(seen.size, stops.size);
    assert.ok(stops.has("door"));
    assert.equal(
      new Set(
        [...stops.values()].map(
          ({ at }) => torch_room_floor(layout, ...at).level,
        ),
      ).size,
      layout.rings.length,
    );
  }
});

test("on the disk arrows lead to the door, and nothing floats", () => {
  for (const layout of WORLD_LAYOUTS) {
    const arrows = guided(layout).walk.arrows();
    assert.ok(arrows.length >= 1);
    for (const { kind, at } of arrows) {
      assert.equal(kind, "ahead");
      assert.ok(at[0] > 0.5);
    }
  }
});

test("only a dead end shows the way back, and it leads out", () => {
  for (const layout of WORLD_LAYOUTS) {
    const room = guided(layout),
      { walk, stops, guide } = room;
    walk.go(named(walk, "ahead").at(-1));
    arrive(room);
    while (named(walk, "ahead").length) {
      walk.go(named(walk, "ahead").at(-1));
      arrive(room);
    }
    assert.equal(guide.goal(), "door");
    const arrows = walk.arrows();
    assert.deepEqual(
      arrows.map(({ kind }) => kind),
      ["back"],
    );
    walk.go(arrows[0]);
    arrive(room);
    assert.ok(walk.now().at[0] < stops.get("door").at[0] - 0.5);
    assert.ok(named(walk, "ahead").length && !named(walk, "back").length);
  }
});

test("from the way to the door, arrows turn up to the path of every tier, and no way leads past a docent", () => {
  for (const layout of WORLD_LAYOUTS.filter(({ rings }) => rings.length > 1)) {
    const { ways, stops, walk, guide, pedestals } = guided(layout),
      name = `torch room ${layout.world}`,
      met = new Set();
    walk.go(named(walk, "ahead").at(-1));
    while (guide.travelling()) {
      walk.step({}, FRAME);
      const further = named(walk, "ahead").at(-1);
      if (further && further.stops.at(-1) !== guide.goal()) walk.go(further);
      for (const side of ["left", "right"])
        for (const { key } of named(walk, "turn", side))
          met.add(`${key.split(" ")[2]} ${side}`);
    }
    assert.deepEqual(
      [...met].sort(),
      layout.rings
        .slice(1)
        .flatMap(({ number }) => [`${number} left`, `${number} right`])
        .sort(),
      name,
    );
    for (const [id, list] of ways)
      for (const { to, points } of list)
        for (const one of pedestals)
          for (const [x, z] of points)
            assert.ok(
              Math.hypot(x - one.x, z - one.z) >= WALK.pedestal,
              `${name}: ${id} to ${to}`,
            );
    for (const { at } of stops.values()) assert.ok(footing(layout, ...at));
  }
});

test("the shortest way to a docent takes the stairs", () => {
  const room = guided(room_of(1)),
    { walk, guide } = room,
    layout = room_of(1),
    { emblems, radius } = layout.rings.at(-1),
    { angle, code } = emblems.find((one) => one.code === "W16-N1a"),
    far = radius * layout.plan.metres_per_unit,
    way = (angle * Math.PI) / 180,
    meet = place_before({
      code,
      x: far * Math.cos(way),
      z: -far * Math.sin(way),
      y: 0.306,
    });
  walk.visit(meet);
  let least = 0,
    metres = 0,
    before = [0, 0, 0];
  arrive(room, ({ at }) => {
    least = Math.min(least, at[0]);
    metres += Math.hypot(at[0] - before[0], at[2] - before[2]);
    before = at;
  });
  assert.equal(guide.met(), code);
  assert.ok(least > -0.1, "not round by the west aisle");
  assert.ok(metres < 11.5, `${metres} m`);
});

test("the walk ends on the arrow, along the middle of the carpet", () => {
  const layout = room_of(5),
    room = guided(layout),
    goal = named(room.walk, "ahead").at(-1);
  assert.ok(room.walk.go(goal));
  arrive(room, ({ at }) => assert.ok(Math.abs(at[2]) < 1e-6));
  const { at, yaw } = room.walk.now();
  assert.ok(Math.hypot(at[0] - goal.at[0], at[2] - goal.at[1]) < 0.01);
  assert.ok(Math.abs(yaw + Math.PI / 2) < 0.03);
});

test("an arrow further on, chosen on the way, is reached without a halt", () => {
  const room = guided(room_of(1)),
    { walk, guide } = room;
  walk.go(named(walk, "ahead")[0]);
  const first = guide.goal();
  for (let i = 0; i < 45; i++) walk.step({}, FRAME);
  const further = named(walk, "ahead").find((one) => one.stops.length > 1);
  assert.ok(further && walk.go(further));
  assert.notEqual(guide.goal(), first);
  let before = walk.now().at[0];
  const speeds = [];
  while (walk.now().at[0] < further.at[0] - 0.8) {
    walk.step({}, FRAME);
    const x = walk.now().at[0];
    speeds.push((x - before) / FRAME);
    before = x;
  }
  assert.ok(Math.min(...speeds.slice(25)) > 0.95 * GUIDE.speed);
});

test("a turning shows its arrows when one comes near, and can be taken on the way", () => {
  const room = guided(room_of(5)),
    { walk, guide, stops } = room;
  walk.step({ yaw: Math.PI }, FRAME); // to the west aisle
  const tier = named(walk, "ahead").find(
    (one) => one.stops.at(-1) === "tier 10",
  );
  assert.ok(tier, "the first ring is in sight");
  walk.go(tier);
  let shown_at = null,
    taken = null;
  while (guide.travelling() && !taken) {
    walk.step({}, FRAME);
    const right = named(walk, "turn", "right").find(({ key }) =>
      key.startsWith("turn tier 10"),
    );
    if (!right) continue;
    const { at } = walk.now(),
      { at: there } = stops.get("tier 10");
    shown_at ??= Math.hypot(at[0] - there[0], at[2] - there[1]);
    if (Math.hypot(at[0] - there[0], at[2] - there[1]) < 1.2) taken = right;
  }
  assert.ok(shown_at > 2 && shown_at < 3.5, `${shown_at}`);
  walk.go(taken);
  arrive(room);
  assert.equal(guide.goal(), taken.stops.at(-1));
  assert.ok(named(walk, "ahead").length >= 1, "the ring goes on");
});

test("by arrows alone one gets everywhere but to the sides of the disk, on carpet, and is never stuck", () => {
  for (const layout of WORLD_LAYOUTS) {
    const room = guided(layout),
      { walk, steps, guide, stops, pedestals } = room,
      one_layer = layout.rings.length === 1,
      start = { id: "centre", yaw: -Math.PI / 2 },
      key = ({ id, yaw }) =>
        `${id} ${Math.round((Math.atan2(Math.sin(yaw), Math.cos(yaw)) * 4) / Math.PI + 8) % 8}`,
      seen = new Map([[key(start), start]]);
    for (const { id, yaw } of seen.values()) {
      const stand = () => {
        guide.begin(id);
        steps.put({ at: stops.get(id).at, yaw, pitch: 0 });
        return walk.arrows().filter((one) => one.stops.length === 1);
      };
      const many = stand().length;
      assert.ok(many, "there is always a way");
      for (let i = 0; i < many; i++) {
        const arrow = stand()[i];
        if (one_layer) assert.ok(["ahead", "back"].includes(arrow.kind));
        assert.ok(walk.go(arrow));
        arrive(room, ({ at: [x, , z] }) => {
          const floor = torch_room_floor(layout, x, z);
          assert.ok(floor && floor.surface !== "stone");
          for (const one of pedestals)
            assert.ok(Math.hypot(x - one.x, z - one.z) > WALK.pedestal - 0.01);
        });
        const next = { id: guide.goal(), yaw: walk.now().yaw };
        if (!seen.has(key(next))) seen.set(key(next), next);
      }
    }
    const been = new Set([...seen.values()].map(({ id }) => id));
    assert.deepEqual(
      [...stops.keys()].filter((id) => !been.has(id)),
      [...stops.keys()].filter((id) => /north|south/.test(id)),
      `torch room ${layout.world}`,
    );
  }
});

test("who walks with the keys is led again from there", () => {
  const room = guided(room_of(1)),
    { walk, guide } = room;
  walk.go(named(walk, "ahead").at(-1));
  for (let i = 0; i < 60; i++) walk.step({}, FRAME);
  walk.step({ forward: 1 }, FRAME);
  assert.ok(!guide.travelling());
  for (let i = 0; i < 50; i++) walk.step({ aside: 1, forward: 0.3 }, FRAME);
  const arrow = walk.arrows()[0];
  assert.ok(walk.go(arrow));
  arrive(room);
  assert.equal(guide.goal(), arrow.stops.at(-1));
});

test("one can look about on the way, and looks ahead again afterwards", () => {
  const room = guided(room_of(1)),
    { walk } = room;
  walk.go(named(walk, "ahead").at(-1));
  for (let i = 0; i < 30; i++) walk.step({ yaw: -0.03, held: true }, FRAME);
  const aside = walk.now().yaw + Math.PI / 2;
  assert.ok(aside > 0.85, `${aside}`);
  for (let i = 0; i < 150; i++) walk.step({}, FRAME);
  assert.ok(Math.abs(walk.now().yaw + Math.PI / 2) < 0.1);
});

test("from anywhere one goes to any docent, to where it would hop, and faces it", () => {
  for (const layout of WORLD_LAYOUTS) {
    const room = guided(layout),
      { walk, guide, pedestals } = room,
      places = pedestals.map(({ x, z }, i) => ({
        code: `${i}`,
        x,
        z,
        y: torch_room_floor(layout, ...place_before({ x, z }).at).y,
      }));
    let last = null;
    for (let i = 0; i < places.length; i++) {
      const place = places[(i * 17) % places.length],
        meet = place_before(place, 0.05),
        name = `torch room ${layout.world}, ${place.code}`;
      assert.ok(footing(layout, ...meet.at), name);
      if (place.code === last) continue;
      last = place.code;
      assert.ok(walk.visit(meet), name);
      let before = walk.now().at;
      assert.equal(guide.going(), place.code);
      arrive(room, ({ at }) => {
        assert.ok(!guide.travelling() || !walk.arrows().length, "no arrows");
        const floor = torch_room_floor(layout, at[0], at[2]);
        assert.ok(floor && floor.surface !== "stone", name);
        for (const one of pedestals)
          assert.ok(
            Math.hypot(at[0] - one.x, at[2] - one.z) > WALK.pedestal - 0.01,
            name,
          );
        assert.ok(Math.hypot(at[0] - before[0], at[2] - before[2]) < 0.04);
        before = at;
      });
      const { at, yaw, pitch } = walk.now();
      assert.ok(Math.hypot(at[0] - meet.at[0], at[2] - meet.at[1]) < 0.01);
      assert.ok(Math.abs(Math.sin((yaw - meet.yaw) / 2)) < 0.02, name);
      assert.ok(Math.abs(pitch - meet.pitch) < 0.02, name);
      assert.equal(guide.met(), place.code);
      assert.equal(guide.going(), null);
      // in conversation nobody else can be chosen, and nothing floats
      const other = places[(i + 1) % places.length];
      assert.ok(!walk.visit(place_before(other)), name);
      const carpet = [];
      for (let k = 0; k < 8; k++) {
        const list = walk.arrows();
        assert.ok(list.every(({ kind }) => kind === "ahead"));
        carpet.push(...list);
        walk.step({ yaw: Math.PI / 4, held: true }, FRAME);
      }
      assert.ok(carpet.length, `${name}: one can leave by an arrow`);
      if (i % 3 === 0) {
        assert.ok(walk.go(carpet[0]), name);
        assert.equal(guide.met(), null, "that ends it");
        arrive(room);
        continue;
      }
      walk.part();
      assert.equal(guide.met(), null);
      const arrows = walk.arrows();
      assert.ok(arrows.length, name);
      if (layout.rings.length === 1)
        assert.ok(arrows.every(({ kind }) => kind !== "turn"));
      if (i % 5 === 0) {
        assert.ok(walk.go(arrows[0]), name);
        arrive(room);
        last = null;
      }
    }
  }
});

test("another docent can be chosen on the way", () => {
  const room = guided(room_of(5)),
    { walk, guide, pedestals } = room,
    [a, b] = [pedestals[2], pedestals.at(-3)];
  walk.visit(place_before({ code: "a", ...a }));
  for (let i = 0; i < 60; i++) walk.step({}, FRAME);
  walk.visit(place_before({ code: "b", ...b }));
  arrive(room);
  assert.equal(guide.met(), "b");
});

test("in conversation the view goes down to the carpet when one turns aside, and back", () => {
  const room = guided(room_of(1)),
    { walk, pedestals } = room,
    meet = place_before({ code: "a", ...pedestals[8] }, 0.1);
  walk.visit(meet);
  arrive(room);
  const wait = () => {
    for (let i = 0; i < 120; i++) walk.step({}, FRAME);
    return walk.now().pitch;
  };
  assert.ok(Math.abs(wait() - meet.pitch) < 0.01);
  walk.step({ yaw: Math.PI / 2 }, FRAME);
  assert.ok(wait() < GUIDE.tilt);
  walk.step({ yaw: -Math.PI / 2 }, FRAME);
  assert.ok(Math.abs(wait() - meet.pitch) < 0.01);
  walk.step({ pitch: 0.5 }, FRAME);
  assert.ok(wait() > meet.pitch + 0.45, "where the player looks is left alone");
});

test("on the way the docent is in the middle of the view, whichever way one goes, and one comes softly to rest", () => {
  for (const world of [1, 5, 7]) {
    const layout = room_of(world),
      room = guided(layout),
      { walk, guide, pedestals } = room;
    for (const k of [3, 9, 14, 6, 17, 2]) {
      const meet = place_before({ code: `${k}`, ...pedestals[k] }, 0.1),
        speeds = [];
      walk.visit(meet);
      let before = null,
        found = false;
      while (guide.travelling()) {
        // pulling at the picture changes nothing
        walk.step({ yaw: 0.05, held: true }, FRAME);
        const { at, yaw } = walk.now(),
          wants = Math.atan2(-(meet.face[0] - at[0]), -(meet.face[1] - at[2])),
          off = Math.abs(Math.sin((yaw - wants) / 2)) * 2;
        found ||= off < 0.02;
        if (found) assert.ok(off < 0.03, `${world} ${k}: ${off}`);
        if (before)
          speeds.push(Math.hypot(at[0] - before[0], at[2] - before[2]) / FRAME);
        before = at;
        assert.ok(speeds.length < 4000, "arrives");
      }
      speeds.slice(1).forEach((v, i) => {
        assert.ok(Math.abs(v - speeds[i]) < 0.13, `${world} ${k}: a jolt`);
      });
      assert.ok(speeds.at(-1) < 0.05, "softly");
      assert.ok(Math.max(...speeds) > 0.3);
      walk.part();
    }
  }
});
