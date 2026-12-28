import assert from "node:assert/strict";
import test from "node:test";
import { FINGERS, shape_hand } from "../src/pages/games/population/KitHand.js";

const part = (way, long, wide = 0.008) => ({
  way,
  side: [0, 0, 1],
  long,
  wide,
  thick: 0.008,
});
/** A hand in its own axes: along, the way the palm faces, away from the little finger. */
const hand = ({ size = 1, height = 0.012, axes } = {}) => {
  const finger = (joint, at, long) => {
    const places = [at];
    for (let i = 0; i < 3; i++)
      places.push(places[i].map((x, k) => x + (k ? 0 : long * size)));
    return {
      joints: [joint, joint + 1, joint + 2],
      places,
      parts: [0, 1, 2].map(() => part([1, 0, 0], long * size)),
    };
  };
  const palm = [];
  for (let x = 0; x < 0.1; x += 0.004)
    for (let z = -0.05; z < 0.045; z += 0.004)
      palm.push([[x, height, z], z > 0.03 && x < 0.06 ? 1 : 0]);
  return {
    axes: axes ?? [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    palm,
    fingers: {
      thumb: finger(0, [0.035, 0, 0.026], 0.035),
      index: finger(3, [0.105, 0, 0.027], 0.036),
      middle: finger(6, [0.105, 0, 0], 0.039),
      ring: finger(9, [0.1, 0, -0.02], 0.035),
      pinky: finger(12, [0.09, 0, -0.037], 0.028),
    },
  };
};
const A = {
  bend: { all: [78, "palm", 14] },
  together: FINGERS,
  thumb: {
    points: [
      [0.55, 0.45, 0.7],
      [0.95, 0.26, 0.06],
      [0.88, 0.38, -0.24],
    ],
    beside: "index",
  },
};
const near = (a, b, by) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const bend_of = (parts, i) => {
  const angle = ([x, y]) => Math.atan2(y, x),
    of = angle(parts[i].way) - (i ? angle(parts[i - 1].way) : 0);
  return ((of * 180) / Math.PI + 360) % 360;
};

test("folded fingers lie on the palm, however long they are and wherever it is", () => {
  for (const given of [{}, { size: 0.85 }, { size: 1.1 }, { height: 0.018 }]) {
    const { parts } = shape_hand(hand(given), A);
    for (const name of FINGERS) {
      const tip = parts[name][2].to[1] - (given.height ?? 0.012);
      assert.ok(tip > 0.003 && tip < 0.011, `${name} ${tip}`);
      near(bend_of(parts[name], 0), 78, 0.01);
    }
  }
});

test("and side by side, touching", () => {
  const { parts } = shape_hand(hand(), A);
  FINGERS.slice(1).forEach((name, i) => {
    for (const n of [1, 2])
      near(
        parts[FINGERS[i]][n].from[2] - parts[name][n].from[2],
        0.016,
        0.0015,
      );
  });
});

test("the thumb closes until it touches the finger beside it, and stays beside it", () => {
  const { parts } = shape_hand(hand(), A),
    { from, to } = parts.thumb[1];
  let least = Infinity;
  for (let i = 0; i <= 20; i++)
    for (const other of parts.index)
      for (let k = 0; k <= 20; k++)
        least = Math.min(
          least,
          Math.hypot(
            ...from.map(
              (x, c) =>
                x +
                ((to[c] - x) * i) / 20 -
                other.from[c] -
                ((other.to[c] - other.from[c]) * k) / 20,
            ),
          ),
        );
  assert.ok(least > 0.0135, `${least}`);
  assert.ok(to[2] > parts.index[1].from[2]);
});

test("a finger can be bent by itself, in degrees", () => {
  const { parts, turns } = shape_hand(hand(), {
    bend: { all: [0, 0, 0], index: [30, 45, 20] },
  });
  [30, 45, 20].forEach((x, i) => near(bend_of(parts.index, i), x, 0.01));
  for (const name of ["middle", "ring", "pinky"])
    near(parts[name][2].to[1], 0, 1e-9);
  assert.equal(turns.length, 12); // nothing was said about the thumb
});

test("the other hand is its mirror image", () => {
  const mirror = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, -1],
    ],
    one = shape_hand(hand(), A).turns,
    other = shape_hand(hand({ axes: mirror }), A).turns;
  one.forEach(([joint, [x, y, z, w]], i) => {
    assert.equal(other[i][0], joint);
    [-x, -y, z, w].forEach((v, k) => near(other[i][1][k], v, 1e-9));
  });
});
