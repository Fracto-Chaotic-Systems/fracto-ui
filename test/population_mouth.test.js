import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  draw_mouth,
  flesh_places,
  lip_edges,
  lining_of,
  lip_place,
  lip_shade,
  lips_of,
  mouth_back,
  mouth_depth,
  mouth_places,
  shade_mouth,
} from "../src/pages/games/population/KitMouth.js";
import {
  curve_lips,
  round_cheeks,
  round_mouth,
} from "../src/pages/games/population/KitSmile.js";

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
    // at the corners the flesh of the cheek shows first, and darkens more slowly
    const corner = Math.abs(part.position[i * 3]) > 0.01;
    if (radius(i) < 0.029 && y > (corner ? -0.15 : -0.165))
      assert.equal(deep[i], 2, `${y}`);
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

test("the skin about the mouth knows its lip, along the skin", () => {
  const { upper, lower } = lip_edges(part),
    lips = lips_of(part),
    depth = lining_of(part);
  for (const i of upper) assert.equal(lips.get(i).far, 0);
  for (const i of lower) assert.equal(lips.get(i).far, 0);
  assert.ok(lips.size > upper.length + lower.length);
  for (const [i, { lip, far }] of lips) {
    assert.ok(far < 0.03);
    const above = part.position[i * 3 + 2] - 1.105;
    if ((depth.get(i) ?? -1) < 0 && Math.abs(above) > 0.005)
      assert.equal(lip, above > 0 ? "upper" : "lower");
  }
});

test("a smiling mouth keeps its thickness and ends round", () => {
  const body = part.position,
    normal = new Float32Array(body.length),
    { upper, lower } = lip_edges(part);
  for (const i of all) normal[i * 3 + 1] = -1; // all skin looks to the front
  const moved = Float32Array.from(body);
  round_mouth(part, normal, body, moved, 1);
  assert.ok(moved.every(Number.isFinite));
  // the middle of the lower lip comes out, the upper one stays
  const middle = (row) => row[row.length >> 1],
    out = (i) => body[i * 3 + 1] - moved[i * 3 + 1];
  assert.ok(out(middle(lower)) > 0.001, `${out(middle(lower))}`);
  assert.ok(Math.abs(out(middle(upper))) < 0.0005);
  // at the ends the lips part, and never cross
  for (const i of upper) assert.ok(moved[i * 3 + 2] >= body[i * 3 + 2] - 1e-6);
  for (const i of lower) assert.ok(moved[i * 3 + 2] <= body[i * 3 + 2] + 1e-6);
  // the face stays
  for (const i of all)
    if (!lips_of(part).has(i))
      for (let c = 0; c < 3; c++)
        assert.equal(moved[i * 3 + c], body[i * 3 + c]);
});

test("the dark reverse of the mouth holds the inside only, and moves with it", () => {
  const geometry = new THREE.BufferGeometry(),
    deep = mouth_depth(part, "body"),
    morph = new THREE.BufferAttribute(
      part.position.map((x) => x * 2),
      3,
    );
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(part.position, 3),
  );
  geometry.setAttribute("mouthDeep", new THREE.BufferAttribute(deep, 1));
  for (const name of ["skinIndex", "skinWeight"])
    geometry.setAttribute(
      name,
      new THREE.BufferAttribute(new Float32Array(part.count * 4), 4),
    );
  geometry.setIndex(new THREE.BufferAttribute(part.index, 1));
  morph.name = "smile";
  geometry.morphAttributes.position = [morph];
  const back = mouth_back(geometry, part, part.source),
    { array, count } = back.attributes.position,
    [moved] = back.morphAttributes.position;
  assert.ok(count > 0 && count < part.count);
  assert.ok(count <= deep.filter((d) => d >= 1).length);
  assert.equal(moved.name, "smile");
  array.forEach((x, k) => assert.equal(moved.array[k], x * 2));
});

test("the flesh in the mouth has the colour of the lips, and knows its corners", () => {
  const place = lip_place(part);
  assert.equal(lips_of(part).get(place).lip, "lower");
  assert.ok(Math.abs(part.position[place * 3]) < 0.01);
  const color = new Float32Array(part.count * 3).fill(0.5);
  color.set([1, 0.4, 0.2], place * 3);
  const out = flesh_places(part, { ...part, name: "body", color }, part.count),
    deep = mouth_depth(part, "body"),
    wide = Math.max(...lip_edges(part).upper.map((i) => part.position[i * 3]));
  for (const i of all) {
    const [own, red, rest, corner] = out.subarray(i * 4, i * 4 + 4);
    assert.equal(own, deep[i]);
    assert.deepEqual([red, Math.floor(rest / 256), rest % 256], [255, 102, 51]);
    const x = Math.abs(part.position[i * 3]);
    if (x < 0.7 * wide) assert.equal(corner, 0);
    if (x > 0.96 * wide) assert.equal(corner, 1);
  }
  const shader = {
    uniforms: {},
    vertexShader: "#include <common>\n#include <begin_vertex>",
    fragmentShader:
      "#include <common>\n#include <color_fragment>\nvec3 outgoingLight = totalSpecular;\n#include <opaque_fragment>",
  };
  draw_mouth(shader, [0.25, 0.75]);
  assert.deepEqual(shader.uniforms.lipPlace.value.toArray(), [0.25, 0.75]);
  assert.match(shader.fragmentShader, /textureLod\(map, lipPlace/);
});

test("a smile gathers flat cheeks into a ball, full ones less", () => {
  // a patch of cheek that looks to the front, its middle out by `high`
  const patch = [];
  for (let x = -4; x <= 4; x++)
    for (let z = -4; z <= 4; z++) patch.push([x / 2, z / 2]);
  const apple = patch.flatMap(([x, z], i) => {
      const r = Math.hypot(x, z);
      return r < 2.2 ? [[i, Math.exp(-r * r), r]] : [];
    }),
    normal = Float32Array.from(patch.flatMap(() => [0, -1, 0])),
    skin = (high) =>
      Float32Array.from(
        patch.flatMap(([x, z]) => [
          x * 0.02,
          -high * Math.exp(-x * x - z * z),
          z * 0.02,
        ]),
      ),
    middle = patch.findIndex(([x, z]) => !x && !z),
    gain = (high) => {
      const body = skin(0.004),
        moved = skin(high),
        was = moved.slice();
      round_cheeks([apple], normal, body, moved, 1);
      patch.forEach(([x, z], i) => {
        if (Math.hypot(x, z) > 2.2)
          assert.equal(moved[i * 3 + 1], was[i * 3 + 1]);
      });
      return was[middle * 3 + 1] - moved[middle * 3 + 1];
    };
  assert.ok(gain(0) > 0.01, `${gain(0)}`);
  assert.ok(gain(0.015) < gain(0) && gain(0.015) > 0);
  assert.equal(gain(0.05), 0);
});
