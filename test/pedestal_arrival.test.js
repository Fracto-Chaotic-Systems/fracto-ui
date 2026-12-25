import assert from "node:assert/strict";
import test from "node:test";
import {
  ARRIVAL_SECONDS,
  TOUCH_SECONDS,
  arrival_at,
  quiet_arrival_at,
} from "../src/pages/games/pedestal/Arrival.js";
import { etch } from "../src/pages/games/pedestal/Pedestal.js";

test("the light comes first, then the docent falls faster and faster and stands", () => {
  assert.equal(arrival_at(0).light, 0);
  assert.equal(arrival_at(0.2).visible, false);
  assert.ok(arrival_at(0.2).light > 0.4);
  const fall = [0.35, 0.5, 0.65, 0.8].map((t) => arrival_at(t).above);
  const steps = fall.slice(1).map((y, i) => fall[i] - y);
  assert.ok(steps.every((d, i) => d > 0 && (i === 0 || d > steps[i - 1])));
  assert.ok(
    arrival_at(TOUCH_SECONDS - 1e-4).above < 1e-3,
    "no step at the end",
  );
  assert.equal(arrival_at(TOUCH_SECONDS).above, 0);
  assert.ok(Math.abs(arrival_at(TOUCH_SECONDS).light - 1) < 1e-9);
  const end = arrival_at(ARRIVAL_SECONDS);
  assert.deepEqual([end.light, end.hop, end.hair, end.above], [0, null, 0, 0]);
  for (let t = 0; t < ARRIVAL_SECONDS; t += 1 / 60) {
    const a = arrival_at(t),
      b = arrival_at(t + 1 / 60);
    assert.ok(Math.abs(a.light - b.light) < 0.1, "the light never flashes");
  }
});

test("with less movement asked for, there is light and no fall", () => {
  for (let t = 0; t < ARRIVAL_SECONDS; t += 0.1) {
    const at = quiet_arrival_at(t);
    assert.deepEqual([at.visible, at.above, at.hop], [true, 0, null]);
    assert.ok(at.light <= 0.5);
  }
  assert.ok(quiet_arrival_at(ARRIVAL_SECONDS).light < 1e-3);
});

test("a long code is etched smaller, never wider than its side of the band", () => {
  const drawn = [];
  const context = {
    font: "",
    measureText(text) {
      return {
        width: text.length * 0.62 * parseFloat(this.font.split(" ")[1]),
      };
    },
    fillText(text) {
      drawn.push([text, this.measureText(text).width]);
    },
  };
  for (const code of ["W3-I1", "W16-N4b", "W16-N14b-longer"])
    etch(context, 1024, 128, code);
  assert.ok(drawn.every(([, width]) => width <= 1024 * 0.8 + 1e-6));
  assert.ok(new Set(drawn.map(([text]) => text)).size === 3);
});
