import assert from "node:assert/strict";
import test from "node:test";
import {
  hang_ties,
  hold_ties,
  swing_ties,
} from "../src/pages/games/population/KitTies.js";

const LONG = 0.2,
  STILL = [0, 0, 0, 1],
  far = (a, b) => Math.hypot(...a.map((x, k) => x - b[k]));

/** A sash of a ring round the waist, a knot, and one end that hangs in front. */
function small_kit() {
  const position = [],
    index = [];
  const strip = (count, point) => {
    const first = position.length / 3;
    for (let i = 0; i < count; i++)
      for (const side of [0, 1]) position.push(...point(i / (count - 1), side));
    for (let i = 0; i < count - 1; i++) {
      const a = first + i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    return Array.from({ length: count * 2 }, (_, i) => first + i);
  };
  strip(60, (t, side) => [
    0.15 * Math.sin(t * 6),
    -0.15 * Math.cos(t * 6),
    0.7 + side * 0.04,
  ]);
  const end = strip(40, (t, side) => [
    side * 0.03 - 0.015,
    -0.16 - t * 0.05, // on a skirt that widens
    0.7 - t * LONG,
  ]);
  const count = position.length / 3,
    source = Array.from({ length: count }, (_, i) => i);
  const sash = {
    count,
    position: new Float32Array(position),
    source,
    index,
    joints: new Uint8Array(count * 4),
    weights: new Uint8Array(count * 4).map((_, i) => (i % 4 ? 0 : 255)),
  };
  const body = { joint: { pelvis: 0 }, rest: [STILL], head: [[0, 0, 0.7]] };
  return { kit: { parts: { sash } }, body, end };
}
const hips = (x, y, z) => ({ p: [[x, y, z]], q: [STILL] });

/** Plays a path of the hips, a frame each 1/30 s; the joints of the end at every frame. */
function play(path, frames, rate = 30) {
  const { kit, body } = small_kit(),
    ties = hang_ties(kit, kit.parts.sash.position, 1),
    swinging = swing_ties(body, ties),
    out = [];
  for (let f = 0; f <= frames; f++)
    out.push(swinging.follow(hips(...path(f / rate)), f / rate));
  return { ties, out };
}
const hop = (t) => {
  const s = Math.min(1, Math.max(0, (t - 0.3) / 0.5));
  return [0, -s, 0.7 + 1.2 * s * (1 - s)];
};

test("an end of the sash hangs as it was made while nothing moves", () => {
  const { ties, out } = play(() => [0, 0, 0.7], 30);
  assert.equal(ties.length, 1);
  for (const joints of out)
    joints.forEach(({ p, q }, k) => {
      assert.ok(far(p, ties[0].line[k]) < 1e-6);
      assert.ok(Math.abs(q[3]) > 1 - 1e-9);
    });
});

test("its vertices go with joints of its own, and all the others do not", () => {
  const { kit, end } = small_kit(),
    { sash } = kit.parts,
    drawn = {
      ...sash,
      joints: sash.joints.slice(),
      weights: sash.weights.slice(),
    };
  hold_ties(hang_ties(kit, sash.position, 1), drawn, sash.position);
  for (let i = 0; i < sash.count; i++) {
    const w = drawn.weights.slice(i * 4, i * 4 + 4);
    assert.equal(w[0] + w[1] + w[2] + w[3], 255);
    if (!end.includes(i)) assert.equal(drawn.joints[i * 4], 0);
  }
  assert.ok(drawn.joints[end.at(-1) * 4] > 1);
});

test("in a hop it waves, never into the skirt nor longer than it is, and comes to rest", () => {
  for (const rate of [15, 30, 60]) {
    const { ties, out } = play(hop, rate * 3.5, rate),
      { line } = ties[0];
    let most = 0,
      sideways = 0;
    out.forEach((joints, f) => {
      const [, y, z] = hop(f / rate);
      joints.forEach(({ p }, k) => {
        assert.ok(p.every(Number.isFinite));
        const hangs = [line[k][0], line[k][1] + y, line[k][2] + z - 0.7];
        assert.ok(p[1] < hangs[1] + 1e-4, "not into the skirt");
        if (k)
          assert.ok(
            Math.abs(far(p, joints[k - 1].p) - far(line[k], line[k - 1])) <
              0.006,
            "as long as it is",
          );
        most = Math.max(most, far(p, hangs));
        sideways = Math.max(sideways, Math.abs(p[0] - hangs[0]));
      });
    });
    assert.ok(most > 0.07, `${rate}: it swings ${most}`);
    assert.ok(sideways > 0.01, `${rate}: it flutters ${sideways}`);
    const [, y, z] = hop(3.5);
    out
      .at(-1)
      .forEach(({ p }, k) =>
        assert.ok(
          far(p, [line[k][0], line[k][1] + y, line[k][2] + z - 0.7]) < 0.004,
          `${rate}: at rest`,
        ),
      );
  }
});

test("a leap in place or time does not fling it", () => {
  const { ties, out } = play((t) => [t > 0.5 ? 2 : 0, 0, 0.7], 30);
  for (const joints of out)
    joints.forEach(({ p }, k) =>
      assert.ok(
        Math.min(far(p, ties[0].line[k]), far(p, plus_x(ties[0].line[k], 2))) <
          1e-6,
      ),
    );
});
const plus_x = ([x, y, z], by) => [x + by, y, z];

test("it hangs while the body rises, and lifts only as it comes down", () => {
  const { ties, out } = play(hop, 24),
    { line } = ties[0],
    lifted = out.map(
      (joints, f) => joints.at(-1).p[2] - (line[5][2] + hop(f / 30)[2] - 0.7),
    ),
    top = Math.round((0.3 + 0.25) * 30);
  assert.ok(Math.max(...lifted.slice(0, top)) < 0.03);
  assert.ok(Math.max(...lifted.slice(top)) > 0.05);
  // and not at once: no more than a few centimetres a frame
  for (let f = 1; f <= 23; f++) assert.ok(lifted[f] - lifted[f - 1] < 0.06);
});

test("in a walk it stays on the skirt and does not swing up", () => {
  const { kit, body } = small_kit(),
    ties = hang_ties(kit, kit.parts.sash.position, 1),
    [free, clings] = [false, true].map((held) => {
      const swinging = swing_ties(body, ties);
      let most = 0;
      for (let f = 0; f <= 120; f++) {
        // the hips sway and turn with every step, for four seconds
        const t = (f / 30) * 2 * Math.PI,
          half = 0.12 * Math.sin(t),
          pose = {
            p: [[0.03 * Math.sin(t), 0, 0.7 + 0.012 * Math.cos(2 * t)]],
            q: [[0, 0, Math.sin(half), Math.cos(half)]],
          };
        const tip = swinging.follow(pose, f / 30, held).at(-1).p,
          still = swing_ties(body, ties).follow(pose, 0).at(-1).p;
        most = Math.max(most, far(tip, still));
      }
      return most;
    });
  assert.ok(clings < 0.05 && clings < free, `${clings}, ${free}`);
  assert.ok(clings > 0.002, "but it trails behind");
});
