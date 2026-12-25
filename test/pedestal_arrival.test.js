import assert from "node:assert/strict";
import test from "node:test";
import {
  ARRIVAL_SECONDS,
  TOUCH_SECONDS,
  arrival_at,
  quiet_light_at,
} from "../src/pages/games/pedestal/Arrival.js";
import { etch, lettering } from "../src/pages/games/pedestal/Pedestal.js";

test("first the light, then the drop, and the light is fullest at the landing", () => {
  assert.deepEqual(arrival_at(0), { drop: null, light: 0 });
  assert.ok(arrival_at(0.2).light > 0.3 && arrival_at(0.2).drop === null);
  // the feet are down in frame 60 of "drop" (counted from 0), 30 frames a second
  assert.ok(Math.abs(arrival_at(TOUCH_SECONDS).drop * 30 - 60) < 1e-6);
  assert.ok(Math.abs(arrival_at(TOUCH_SECONDS).light - 1) < 1e-9);
  assert.equal(arrival_at(ARRIVAL_SECONDS).light, 0);
  for (let t = 0; t < ARRIVAL_SECONDS; t += 1 / 60)
    assert.ok(
      Math.abs(arrival_at(t).light - arrival_at(t + 1 / 60).light) < 0.1,
      "the light never flashes",
    );
});

test("with less movement asked for, the light is soft", () => {
  for (let t = 0; t < ARRIVAL_SECONDS; t += 0.1)
    assert.ok(quiet_light_at(t) <= 0.5);
  assert.ok(quiet_light_at(ARRIVAL_SECONDS) < 1e-3);
});

test("a code sits in the middle of its plate and never runs over it", () => {
  const drawn = [];
  const context = {
    font: "",
    measureText(text) {
      const size = parseFloat(this.font.split(" ")[1]),
        width = text.length * 0.62 * size;
      return {
        width,
        actualBoundingBoxLeft: -0.05 * size,
        actualBoundingBoxRight: width - 0.02 * size,
        actualBoundingBoxAscent: 0.72 * size,
        actualBoundingBoxDescent: 0.01 * size,
      };
    },
    fillText: (text, x, y) => drawn.push([text, x, y]),
    strokeText() {},
  };
  for (const code of ["W3-I1", "W16-N4b", "W16-N14b-longer"]) {
    const { x, y, width } = lettering(context, 640, 154, code),
      ink = context.measureText(code);
    assert.ok(width < 640 - 60);
    const above = y - ink.actualBoundingBoxAscent,
      below = 154 - (y + ink.actualBoundingBoxDescent),
      left = x - ink.actualBoundingBoxLeft,
      right = 640 - (x + ink.actualBoundingBoxRight);
    assert.ok(Math.abs(above - below) < 1e-6 && Math.abs(left - right) < 1e-6);
    etch(context, 640, 154, code);
    assert.deepEqual(drawn.at(-1), [code, x, y]);
  }
});
