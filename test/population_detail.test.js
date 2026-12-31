import assert from "node:assert/strict";
import test from "node:test";
import {
  BUDGETS,
  PER_PIXEL,
  blur_of,
  create_budget,
  create_sharing,
  first_budget,
  near_of,
  pixels_of,
  share_out,
} from "../src/pages/games/population/CrowdDetail.js";
import {
  LEVEL_ERRORS,
  thinned,
} from "../src/pages/games/population/KitDetail.js";
import { simplify_now } from "../src/pages/games/population/KitSimplify.js";

const COSTS = [150_000, 60_000, 20_000, 8_000, 3_500];
const crowd = (n) =>
  Array.from({ length: n }, (_, i) => ({
    id: i,
    distance: 2 + i * 0.5,
    costs: COSTS,
  }));
const total = (levels) =>
  [...levels.values()].reduce((sum, level) => sum + COSTS[level], 0);

test("a crowd keeps to its budget, and the nearest have the most detail", () => {
  for (const budget of [250_000, 500_000, 1_000_000, 2_000_000]) {
    const { levels, triangles, limited } = share_out(
        crowd(33),
        budget,
        LEVEL_ERRORS,
        9000, // so close that all of them could do with more
      ),
      list = [...levels.values()];
    assert.equal(triangles, total(levels));
    assert.ok(triangles <= budget, `${triangles} of ${budget}`);
    assert.ok(triangles > budget * 0.8, `${triangles} of ${budget}`);
    assert.ok(limited);
    list.forEach((level, i) => assert.ok(!i || level >= list[i - 1]));
  }
});

test("the nearest is served first, whatever is left for the others", () => {
  const people = crowd(33),
    { levels } = share_out(people, 280_000, LEVEL_ERRORS, 9000);
  assert.equal(levels.get(0), 0);
  assert.ok(levels.get(32) === 4);
});

test("nobody gets more triangles than fit its pixels, however large the budget", () => {
  const scale = 1300,
    people = crowd(33),
    { levels, limited } = share_out(people, 1e9, LEVEL_ERRORS, scale);
  assert.equal(limited, false);
  for (const { id, distance } of people) {
    const level = levels.get(id),
      most = PER_PIXEL * pixels_of(1.3, distance, scale);
    // one level rougher would have been too rough
    if (level < 4) assert.ok(COSTS[level + 1] < most);
  }
  // and a model ten times as fine costs a crowd no more, but for those who stand near
  const finer = people.map((one) => ({
      ...one,
      costs: [1_500_000, ...COSTS.slice(1)],
    })),
    same = share_out(finer, 1e9, LEVEL_ERRORS, scale).levels;
  assert.deepEqual(same, levels);
});

test("what a lens blurs needs less detail", () => {
  const scale = 3000,
    lens = { aperture: 0.03, focus: 2 };
  assert.equal(blur_of(lens, 2, scale), 0);
  assert.ok(blur_of(lens, 8, scale) > blur_of(lens, 4, scale));
  assert.equal(blur_of({}, 8, scale), 0);
  const people = crowd(20),
    sharp = share_out(people, 1e9, LEVEL_ERRORS, scale),
    soft = share_out(
      people.map((one) => ({
        ...one,
        blur: blur_of(lens, one.distance, scale),
      })),
      1e9,
      LEVEL_ERRORS,
      scale,
    );
  assert.equal(soft.levels.get(0), sharp.levels.get(0));
  assert.ok(soft.triangles < sharp.triangles / 2);
});

test("everybody is drawn, however small the budget", () => {
  const { levels, limited } = share_out(crowd(50), 1000, LEVEL_ERRORS, 1700);
  assert.ok(limited);
  assert.ok([...levels.values()].every((level) => level === 4));
});

test("nothing is spent on detail that is too small to see", () => {
  const far = [{ id: 1, distance: 100, costs: COSTS }];
  const { levels, limited } = share_out(far, 1e6, LEVEL_ERRORS, 1000);
  assert.equal(levels.get(1), 4);
  assert.equal(limited, false);
});

test("detail does not flicker where two levels meet", () => {
  const scale = 1000,
    // full detail begins where two triangles a pixel are more than level 1 has
    distance = Math.sqrt((PER_PIXEL * pixels_of(1.3, 1, scale)) / COSTS[1]);
  const at = (d, level) =>
    share_out(
      [{ id: 1, distance: d, costs: COSTS, level }],
      1e6,
      LEVEL_ERRORS,
      scale,
    ).levels.get(1);
  assert.equal(at(distance * 1.05, 1), 1);
  assert.equal(at(distance * 1.05, 0), 0);
  assert.equal(at(distance * 1.3, 0), 1);
});

test("swaying changes nobody's detail, moving and another budget do", () => {
  const share = create_sharing(LEVEL_ERRORS),
    scale = 4000,
    at = (sway, budget = 400_000) =>
      share(
        crowd(23).map((one) => ({
          ...one,
          distance: 9 + one.id * 0.01 + sway * Math.sin(one.id * 7),
        })),
        budget,
        scale,
      ).levels,
    first = at(0);
  for (let t = 0; t < 60; t++)
    assert.equal(at(0.1 * Math.sin(t), 400_000 + 500 * t), first);
  assert.notEqual(at(0.5), first);
  const now = at(0.5);
  assert.notEqual(at(0.5, 600_000), now);
  const less = at(0.5, 200_000);
  assert.ok(
    [...less.values()].reduce((sum, l) => sum + COSTS[l], 0) <= 200_000,
  );
});

test("drawing begins farther away when everybody is far, and never in front of a face", () => {
  assert.equal(near_of(0.3), 0.05);
  assert.ok(near_of(18) > 1.5);
  for (const d of [0.6, 2, 9, 40]) assert.ok(near_of(d) <= d * 0.1 + 1e-9);
});

/** Frames of `ms(value)` for some seconds. */
const run = (budget, ms, seconds, from = 0) => {
  let time = from;
  while (time < from + seconds * 1000) {
    time += ms(budget.value);
    budget.frame(time, budget.value, true);
  }
  return time;
};

test("the budget settles where the device keeps up", () => {
  // a device that draws 50 triangles a microsecond, shown at 60 frames a second
  const budget = create_budget(first_budget());
  const ms = (value) => Math.max(1, Math.ceil(value / 600_000)) * 16.7;
  run(budget, ms, 60);
  assert.ok(budget.value <= 600_000 * 1.25 && budget.value > 300_000);
  const fast = create_budget(first_budget({ touch: true }));
  run(fast, () => 16.7, 60);
  assert.equal(fast.value, BUDGETS.most);
});

test("a slow moment with few triangles does not cost the next near view its detail", () => {
  const budget = create_budget(1_000_000);
  let time = 0;
  const some = (frames, ms, triangles, limited) => {
    for (let i = 0; i < frames; i++)
      budget.frame((time += ms), triangles, limited);
  };
  some(120, 16.7, 950_000, false); // near
  some(60, 40, 140_000, false); // far off, and something else is slow
  assert.equal(budget.value, 1_000_000);
});

test("two who stand side by side do not swap their detail when they sway", () => {
  const pair = (a, b, levels) => [
    { id: "a", distance: a, costs: COSTS, level: levels.get("a") },
    { id: "b", distance: b, costs: COSTS, level: levels.get("b") },
  ];
  const first = share_out(
    pair(2, 2.01, new Map()),
    170_000,
    LEVEL_ERRORS,
    3000,
  ).levels;
  assert.ok(first.get("a") < first.get("b"));
  const after = (a, b) =>
    share_out(pair(a, b, first), 170_000, LEVEL_ERRORS, 3000).levels;
  assert.deepEqual(after(2.01, 2), first);
  // but when the view goes over to the other one, so does the detail, at once
  assert.ok(after(4, 2).get("b") < after(4, 2).get("a"));
});

test("detail is given back when triangles are not what is slow", () => {
  const budget = create_budget(1_000_000);
  run(budget, () => 40, 12);
  assert.equal(budget.value, 1_000_000);
});

test("a device begins with what it probably can do", () => {
  assert.ok(first_budget({ touch: true }) < first_budget({ cores: 4 }));
  assert.ok(first_budget({ cores: 4 }) < first_budget({ cores: 12 }));
});

test("a mesh is simplified on its own points, and keeps its form and edge", () => {
  // a sheet with a hump, and a seam in its picture along the middle
  const N = 40,
    position = [],
    source = [],
    index = [];
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      const [x, y] = [i / N, j / N];
      position.push(
        x,
        y,
        0.2 * Math.exp(-((x - 0.5) ** 2 + (y - 0.5) ** 2) * 30),
      );
    }
  const drawn = new Map(),
    vertex = (i, j, side) => {
      const key = `${i} ${j} ${i === N / 2 ? side : 0}`;
      if (!drawn.has(key)) {
        drawn.set(key, source.length);
        source.push(j * (N + 1) + i);
      }
      return drawn.get(key);
    };
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const side = i < N / 2 ? 0 : 1,
        [a, b, c, d] = [
          vertex(i, j, side),
          vertex(i + 1, j, side),
          vertex(i + 1, j + 1, side),
          vertex(i, j + 1, side),
        ];
      index.push(a, b, c, a, c, d);
    }
  const [half, rough] = simplify_now({ position, source, index }, [
    { count: 1600, error: 0.01 },
    { count: 200, error: 0.05 },
  ]);
  assert.ok(half.index.length / 3 <= 1600 && half.index.length / 3 > 1500);
  assert.ok(rough.index.length / 3 <= 202);
  assert.ok(half.error <= rough.error);
  const on_right = new Set(
    index.filter((r) => position[source[r] * 3] > 0.5 + 1e-9),
  );
  for (const { index: list } of [half, rough]) {
    let area = 0;
    for (let f = 0; f < list.length; f += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => source[list[f + k]] * 3),
        flat =
          (position[b] - position[a]) * (position[c + 1] - position[a + 1]) -
          (position[c] - position[a]) * (position[b + 1] - position[a + 1]);
      assert.ok(flat > 0, "no face turned over");
      area += flat / 2;
      // a triangle is on one side of the seam
      const right = [0, 1, 2].filter((k) => on_right.has(list[f + k])).length,
        left = [0, 1, 2].filter(
          (k) => position[source[list[f + k]] * 3] < 0.5 - 1e-9,
        ).length;
      assert.ok(!(right && left));
    }
    assert.ok(Math.abs(area - 1) < 1e-6, `the sheet is whole: ${area}`);
  }
});

test("hairs are thinned evenly and stay whole", () => {
  const index = Array.from({ length: 60 }, (_, i) => i),
    some = thinned(index, 10, 0.5);
  assert.equal(some.length, 30);
  for (let i = 0; i < some.length; i += 6)
    assert.deepEqual(
      Array.from(some.subarray(i, i + 6)),
      Array.from({ length: 6 }, (_, k) => some[i] + k),
    );
});
