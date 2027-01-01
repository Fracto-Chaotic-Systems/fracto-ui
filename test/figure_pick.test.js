import assert from "node:assert/strict";
import test from "node:test";
import {
  figure_under,
  off_figure,
} from "../src/pages/games/population/FigurePick.js";

const rod = (x, deep) => [
  { x, y: 100, deep },
  { x, y: 300, deep },
];
const figure = (id, x, far) => ({ id, far, ends: rod(x, far), thick: [0.12] });

test("a figure is as thick in the picture as it is near", () => {
  const near = off_figure({ x: 150, y: 200 }, rod(100, 1), [0.12], 500),
    far = off_figure({ x: 150, y: 200 }, rod(100, 5), [0.12], 500);
  assert.ok(near < 0 && far > 0);
  assert.ok(off_figure({ x: 100, y: 200 }, rod(100, 5), [0.12], 500) < 0);
  assert.equal(
    off_figure({ x: 100, y: 200 }, rod(100, -1), [0.12], 500),
    Infinity,
    "behind the eye",
  );
});

test("the nearer one is chosen, beside them nobody, and a finger may miss a little", () => {
  const two = [figure("far", 100, 5), figure("near", 110, 2)];
  assert.equal(figure_under({ x: 105, y: 200 }, two, 500), "near");
  assert.equal(figure_under({ x: 300, y: 200 }, two, 500), null);
  const edge = { x: 100 - 16.5 - 8, y: 200 };
  assert.equal(figure_under(edge, [two[0]], 500), null);
  assert.equal(figure_under({ ...edge, touch: true }, [two[0]], 500), "far");
});
