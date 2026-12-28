import assert from "node:assert/strict";
import test from "node:test";
import {
  draw_mouth,
  lining_of,
  mouth_depth,
  mouth_places,
} from "../src/pages/games/population/KitMouth.js";

/** A head like a trumpet: a face outside, that turns in at the lips (y -0.18) and goes back to the palate. */
function pipe() {
  const position = [],
    index = [],
    AROUND = 16,
    rings = [];
  for (let y = -0.1; y > -0.178; y -= 0.004)
    rings.push([0.06 + (y + 0.178) / 2, y]);
  rings.push([0.05, -0.18], [0.04, -0.181], [0.03, -0.18]);
  for (let y = -0.176; y < -0.074; y += 0.004) rings.push([0.018, y]);
  for (const [r, y] of rings)
    for (let k = 0; k < AROUND; k++) {
      const a = (k / AROUND) * 2 * Math.PI;
      position.push(Math.cos(a) * r, y, 1.105 + Math.sin(a) * r);
    }
  for (let ring = 1; ring < rings.length; ring++)
    for (let k = 0; k < AROUND; k++) {
      const next = (k + 1) % AROUND,
        [a, b] = [(ring - 1) * AROUND + k, (ring - 1) * AROUND + next],
        [c, d] = [ring * AROUND + k, ring * AROUND + next];
      index.push(a, b, d, a, d, c);
    }
  const count = position.length / 3;
  return {
    count,
    position: Float32Array.from(position),
    index: Uint32Array.from(index),
    source: Uint32Array.from({ length: count }, (_, i) => i),
  };
}
const part = pipe(),
  radius = (i) =>
    Math.hypot(part.position[i * 3], part.position[i * 3 + 2] - 1.105),
  all = Array.from({ length: part.count }, (_, i) => i);

test("the inside of the mouth is dark, the face is not", () => {
  const deep = mouth_depth(part, "body");
  for (const i of all) {
    const y = part.position[i * 3 + 1];
    if (radius(i) < 0.029 && y > -0.165) assert.equal(deep[i], 2, `${y}`);
    if (radius(i) > 0.055 && y > -0.165) assert.equal(deep[i], 0, `${y}`);
  }
  // behind the lips it only grows darker
  const inside = [...lining_of(part)].filter(([, d]) => d > 0);
  assert.ok(inside.length > 200);
  for (const [i] of inside) assert.ok(deep[i] >= 1);
});

test("the front teeth keep their light, their backs and the back ones do not", () => {
  const row = {
    count: 6,
    // two walls: one seen from the front, one from behind; and one far back
    position: Float32Array.from([
      -0.01, -0.17, 1.05, 0.01, -0.17, 1.05, 0, -0.17, 1.06, -0.01, -0.1, 1.05,
      0.01, -0.1, 1.05, 0, -0.1, 1.06,
    ]),
    index: Uint32Array.from([0, 1, 2, 3, 4, 5]),
    source: Uint32Array.from([0, 1, 2, 3, 4, 5]),
  };
  const front = mouth_depth(row, "teeth"),
    back = mouth_depth(
      { ...row, index: Uint32Array.from([0, 2, 1, 3, 5, 4]) },
      "teeth",
    );
  assert.ok(front[0] < 0.1 && front[3] === 2);
  assert.ok(back[0] > 1.9);
  assert.deepEqual(
    [...mouth_places(row, { name: "teeth", source: [3, 0], count: 2 }, 3)],
    [front[3], front[0], 0],
  );
  assert.equal(mouth_depth(row, "eyes"), mouth_depth(row, "eyes"));
});

test("shine and light are both taken away in the shader", () => {
  const shader = {
    vertexShader: "#include <common>\n#include <begin_vertex>",
    fragmentShader:
      "#include <common>\nvec3 outgoingLight = totalSpecular;\n#include <opaque_fragment>",
  };
  draw_mouth(shader);
  assert.match(shader.vertexShader, /vMouthDeep = mouthDeep/);
  assert.match(
    shader.fragmentShader,
    /totalSpecular \*=[\s\S]*vec3 outgoingLight =[\s\S]*outgoingLight \*=[\s\S]*opaque_fragment/,
  );
});
