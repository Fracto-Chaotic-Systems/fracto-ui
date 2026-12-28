import assert from "node:assert/strict";
import test from "node:test";
import {
  draw_mouth,
  lip_edges,
  lining_of,
  lip_shade,
  mouth_depth,
  mouth_places,
  shade_mouth,
} from "../src/pages/games/population/KitMouth.js";
import { curve_lips } from "../src/pages/games/population/KitSmile.js";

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
      -0.003, -0.17, 1.05, 0.003, -0.17, 1.05, 0, -0.17, 1.06, -0.01, -0.1,
      1.05, 0.01, -0.1, 1.05, 0, -0.1, 1.06,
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
  assert.ok(back[0] > 1.3);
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

test("the row of teeth grows darker toward its sides", () => {
  const count = 7,
    at = Array.from({ length: count }, (_, k) => (k * 15 * Math.PI) / 180),
    row = {
      count,
      position: Float32Array.from(
        at.flatMap((a) => [Math.sin(a) * 0.04, -0.13 - Math.cos(a) * 0.04, 1]),
      ),
      index: new Uint32Array(0),
      source: Uint32Array.from({ length: count }, (_, i) => i),
    },
    deep = mouth_depth(row, "teeth");
  assert.equal(deep[0], 0);
  for (let k = 1; k < count; k++)
    assert.ok(deep[k] > deep[k - 1] || !deep[k], `${[...deep]}`);
  // in the shade at the side, but still teeth
  assert.ok(deep[count - 1] > 1.4 && deep[count - 1] < 2);
});

test("the shade of the upper lip goes where the lip goes", () => {
  const raised = new Float32Array(part.count * 3);
  for (const i of all) raised[i * 3 + 2] = 0.01;
  const skin = {
      geometry: {
        attributes: { position: { array: part.position } },
        morphAttributes: { position: [{ array: raised }] },
      },
      morphTargetInfluences: [0],
    },
    lips = lip_shade({ parts: { body: part } }, skin, part.source),
    was = lips.upper.slice(),
    middle = (was.length - 1) / 2;
  // the test's lips are a ring about z 1.105: the upper one is above that
  assert.ok(was[middle] > 1.12 && was[middle] < 1.17, `${was[middle]}`);
  skin.morphTargetInfluences[0] = 0.5;
  lips.follow();
  lips.upper.forEach((z, i) => assert.ok(Math.abs(z - was[i] - 0.005) < 1e-6));
  const material = {},
    shader = {
      uniforms: {},
      vertexShader:
        "#include <common>\n#include <begin_vertex>\n#include <morphtarget_vertex>",
      fragmentShader:
        "#include <common>\nvec3 outgoingLight = totalSpecular;\n#include <opaque_fragment>",
    };
  shade_mouth(material, lips);
  material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.lipUpper.value, lips.upper); // the same list, so that it follows
  assert.match(shader.fragmentShader, /underLip[\s\S]*outgoingLight \*=/);
});

test("a smile bends the lips in a curve, not in two straight lines", () => {
  const { upper } = lip_edges(part),
    body = part.position,
    [left, right] = [1, -1].map((side) =>
      Math.max(...upper.map((i) => body[i * 3] * side)),
    ),
    place = (x) => Math.min(1, Math.abs(x) / (x < 0 ? right : left)),
    // the corners up and back, and all between them evenly
    straight = body.map((x, k) => {
      return x + (k % 3 ? 0.01 * place(body[k - (k % 3)]) : 0);
    }),
    moved = straight.slice();
  curve_lips(part, body, moved);
  for (const i of upper) {
    const u = place(body[i * 3]),
      rise = moved[i * 3 + 2] - body[i * 3 + 2];
    assert.equal(moved[i * 3], body[i * 3]);
    assert.ok(Math.abs(rise - 0.01 * u ** 3) < 0.0006, `${u} ${rise}`);
  }
  // the chin and the nose have no part in it
  for (const i of all)
    if (radius(i) > 0.055) assert.equal(moved[i * 3 + 2], straight[i * 3 + 2]);
});
