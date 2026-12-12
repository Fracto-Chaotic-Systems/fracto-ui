import test from "node:test";
import assert from "node:assert/strict";
import {
  orbital_cycle_multiplier,
  CYCLE_MULTIPLIER_UNIT_TOLERANCE,
} from "@fracto/sdk/orbitals/FractoSeedSurveyConfirmation.js";
import {
  orbital_confirmation,
  orbital_closure_error,
  ORBIT_CLOSURE_TOLERANCE,
} from "../src/pages/assets/surveys/SeedSurveyOrbitConfirmation.js";

test("cycle multipliers measure stability independently of product confidence", () => {
  const stable = orbital_cycle_multiplier([
    { x: 0, y: 0 },
    { x: -1, y: 0 },
  ]);
  assert.equal(stable.magnitude, 0);
  assert.equal(stable.stability, "attracting");
  const points = [
    { x: -0.2646889793173286, y: -1.0199134543453776 },
    { x: -0.7353110206826714, y: 1.0199134543453776 },
  ];
  const result = orbital_cycle_multiplier(points);
  assert.ok(Math.abs(result.re - 4 * 1.2348521779) < 1e-12);
  assert.ok(Math.abs(result.im - 4 * 0.4799937519) < 1e-12);
  assert.equal(result.stability, "repelling");
  assert.ok(Math.abs(orbital_confirmation(points, 1).confidence - 1) < 1e-12);
  assert.deepEqual(orbital_cycle_multiplier([...points].reverse()), result);
});

test("three reported period-four orbits have the expected complex multipliers", () => {
  const examples = [
    [-1.057028959399, 0.55817207523, 32.108266225276, -13.776828647282],
    [-0.954657705774, 0.783668091144, 17.129936589858, 10.102706695849],
    [-0.342105919225, 0.252176257949, 1.565612487245, 0.066839455046],
  ];
  for (const [x, y, re, im] of examples) {
    const points = [{ x, y }];
    for (let i = 1; i < 4; i++) {
      const z = points[i - 1];
      points.push({
        x: z.x * z.x - z.y * z.y + 0.2348521779,
        y: 2 * z.x * z.y + 0.4799937519,
      });
    }
    const result = orbital_cycle_multiplier(points);
    assert.ok(Math.abs(result.re - re) < 1e-8);
    assert.ok(Math.abs(result.im - im) < 1e-8);
    assert.ok(Math.abs(result.magnitude - Math.hypot(re, im)) < 1e-8);
    assert.equal(result.stability, "repelling");
  }
});

test("fixed points, the near-unit band, and invalid multipliers", () => {
  assert.equal(
    orbital_cycle_multiplier([{ x: 0.002315092236, y: 0.482226549783 }])
      .stability,
    "attracting",
  );
  const band = CYCLE_MULTIPLIER_UNIT_TOLERANCE;
  for (const magnitude of [1 - band / 2, 1, 1 + band / 2]) {
    assert.equal(
      orbital_cycle_multiplier([{ x: 0, y: magnitude / 2 }]).stability,
      "near_neutral",
    );
  }
  assert.equal(
    orbital_cycle_multiplier([{ x: (1 - 2 * band) / 2, y: 0 }]).stability,
    "attracting",
  );
  assert.equal(
    orbital_cycle_multiplier([{ x: (1 + 2 * band) / 2, y: 0 }]).stability,
    "repelling",
  );
  for (const points of [
    null,
    [],
    [null],
    [{ x: NaN, y: 0 }],
    [{ x: 0, y: Infinity }],
    [{ x: Number.MAX_VALUE, y: 0 }],
  ]) {
    assert.equal(orbital_cycle_multiplier(points), null);
  }
});

test("cyclic sums include the last-to-first pair and complex multiplication", () => {
  const result = orbital_confirmation(
    [
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: 0 },
    ],
    1,
  );
  assert.deepEqual(result, {
    re: -1,
    im: 1,
    length: Math.SQRT2,
    length_error: Math.SQRT2 - 1,
    confidence: 2 - Math.SQRT2,
  });
});

test("unit product and magnitude threshold", () => {
  const points = [
    { x: 0.5, y: 0 },
    { x: 0.5, y: 0 },
    { x: 0.5, y: 0 },
  ];
  assert.equal(orbital_confirmation(points, 0.25), null);
  assert.equal(orbital_confirmation(points, null), null);
  assert.equal(orbital_confirmation([], 1), null);
  assert.equal(orbital_confirmation(points, 0.251).length_error, 0);
});

test("confidence compares product length rather than angle and clamps at zero", () => {
  assert.equal(orbital_confirmation([{ x: 0, y: 0.5 }], 1).confidence, 1);
  assert.equal(orbital_confirmation([{ x: 2, y: 0 }], 2).confidence, 0);
  assert.equal(orbital_confirmation([{ x: NaN, y: 0 }], 1), null);
});

test("closure checks every transition, including wraparound, independently of confidence", () => {
  assert.equal(
    orbital_closure_error(
      [
        { x: 0, y: 0 },
        { x: -1, y: 0 },
      ],
      { x: -1, y: 0 },
    ),
    0,
  );
  assert.equal(orbital_closure_error([{ x: 0.5, y: 0 }], { x: 0.25, y: 0 }), 0);
  assert.equal(orbital_closure_error([], { x: 0, y: 0 }), null);
  assert.equal(orbital_closure_error([{ x: NaN, y: 0 }], { x: 0, y: 0 }), null);
  assert.equal(orbital_closure_error([{ x: 0, y: 0 }], null), null);
  assert.equal(
    orbital_closure_error([{ x: 0, y: 0 }], {
      x: ORBIT_CLOSURE_TOLERANCE,
      y: 0,
    }),
    ORBIT_CLOSURE_TOLERANCE,
  );
  const points = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 },
  ];
  assert.equal(orbital_closure_error(points, { x: 1, y: 0 }), 5);
  assert.equal(
    orbital_closure_error(
      [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
        { x: 1, y: 0 },
      ],
      { x: 0, y: 0 },
    ),
    3,
    "an internal transition can be worse than wraparound",
  );
});
