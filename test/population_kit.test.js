import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import test from "node:test";
import { open_kit } from "../src/pages/games/population/KitFile.js";
import {
  full_genome,
  gene_weights,
  hsv,
  paint,
  shape_of,
  world_base,
} from "../src/pages/games/population/KitGenes.js";
import {
  chain,
  open_movement,
  pose_at,
  rotate,
} from "../src/pages/games/population/KitMovement.js";
import {
  INSIDE,
  body_of,
  dark_inside,
  lining_tone,
  soften_shine,
} from "../src/pages/games/population/KitCharacter.js";

const TYPES = {
  f32: Float32Array,
  i16: Int16Array,
  u16: Uint16Array,
  u8: Uint8Array,
};
/** A tiny species: a triangle for a body, one strand rooted on its top corner. */
function small_kit(more = () => ({})) {
  const chunks = [];
  let size = 0;
  const block = (list, type, scale) => {
    const bytes = new Uint8Array(TYPES[type].from(list).buffer),
      at = size;
    chunks.push([at, bytes]);
    size += Math.ceil(bytes.length / 4) * 4;
    return [at, list.length, type, ...(scale ? [scale] : [])];
  };
  const extra = more(block);
  const doc = {
    schema: "fracto-character-kit/1",
    axes: "blender",
    constants: { still: 0.8 },
    genes: [
      { name: "stature", value: 2, range: [1, 3] },
      { name: "age", value: 0.5, range: [0, 1] },
      { name: "eye", value: "blue", choices: ["blue", "green"] },
      ...(extra.genes ?? []),
    ],
    years: [
      ["young", 0.6],
      ["old", null],
    ],
    pattern_hue: { 1: 0, 5: 115 },
    height: { gene: "stature", part: "body" },
    skeleton: [
      {
        name: "Root",
        parent: -1,
        head: [0, 0, 0],
        rest: [0, 0, 0, 1],
        tail: [0, 0, 0.1],
      },
      {
        name: "pelvis",
        parent: 0,
        head: [0, 0, 1],
        rest: [0, 0, 0, 1],
        tail: [0, 0, 1.1],
      },
    ],
    parts: {
      body: {
        count: 3,
        position: block([-1, 0, 0, 1, 0, 0, 0, 0, 2], "f32"),
        source: block([0, 1, 2], "u16"),
        index: block([0, 1, 2], "u16"),
        masks: { top: block([0, 0, 127], "u8", 1 / 127) },
        colours: [
          { op: "fill", color: { rgb: [0.5, 0.5, 0.5] } },
          { op: "mix", mask: "top", amount: 1, color: { hsv: ["@", 1, 1] } },
          ...(extra.colours ?? []),
        ],
      },
      hairs: {
        count: 1,
        position: block([0, 0, 2.1], "f32"),
        source: block([0], "u16"),
        index: block([], "u16"),
        root: block([2], "u16"),
        colours: null,
      },
    },
    changes: {
      age: [
        {
          value: 0,
          parts: {
            body: {
              i: block([2], "u16"),
              d: block([0, 0, -1000], "i16", 0.001),
            },
          },
        },
        {
          value: 1,
          parts: {
            body: {
              i: block([2], "u16"),
              d: block([0, 1000, 0], "i16", 0.001),
            },
          },
        },
      ],
      ...(extra.changes ?? {}),
    },
  };
  const buffer = new ArrayBuffer(size);
  for (const [at, bytes] of chunks) new Uint8Array(buffer).set(bytes, at);
  return open_kit(doc, buffer);
}

test("genes are read between their samples and kept within reach", () => {
  const kit = small_kit();
  const genome = full_genome(kit, { age: 9, eye: "purple", unknown: 1 });
  assert.deepEqual(genome, { still: 0.8, stature: 2, age: 1, eye: "blue" });
  const [low, high] = kit.changes.age;
  assert.deepEqual(gene_weights(kit.gene.age, kit.changes.age, 0.25), [
    [low, 0.5],
  ]);
  assert.deepEqual(gene_weights(kit.gene.age, kit.changes.age, 0.5), []);
  assert.deepEqual(gene_weights(kit.gene.age, kit.changes.age, 1), [[high, 1]]);
});

test("a shape stands on the ground at its height, and strands follow their root", () => {
  const kit = small_kit(),
    { parts, scale } = shape_of(kit, full_genome(kit, { age: 0, stature: 3 }));
  assert.equal(scale, 3); // the body shrank to 1 m and is drawn 3 m tall
  assert.ok(Math.abs(parts.body[8] - 3) < 1e-6);
  assert.ok(Math.abs(parts.hairs[2] - 3.3) < 1e-6);
});

test("a new characteristic needs no code: shape, colour and slider come from the kit", () => {
  const kit = small_kit((block) => ({
    genes: [{ name: "freckles", value: 0, range: [0, 1] }],
    colours: [
      { op: "mix", mask: "top", amount: "freckles", color: { rgb: [0, 0, 0] } },
    ],
    changes: {
      freckles: [
        {
          value: 1,
          parts: {
            body: { d: block([0, 0, 0, 500, 0, 0, 0, 0, 0], "i16", 0.001) },
          },
        },
      ],
    },
  }));
  const with_it = full_genome(kit, { freckles: 1 });
  assert.ok(Math.abs(shape_of(kit, with_it).parts.body[3] - 1.5) < 1e-6);
  assert.deepEqual([...paint(kit, "body", with_it, 5).slice(6)], [0, 0, 0]);
});

test("colour comes in layers, in the hue of the docent's world", () => {
  const kit = small_kit(),
    colours = paint(kit, "body", full_genome(kit), 10);
  assert.equal(world_base(10), 5);
  assert.deepEqual([...colours.slice(0, 3)], [0.5, 0.5, 0.5]);
  hsv(115, 1, 1).forEach((c, k) =>
    assert.ok(Math.abs(colours[6 + k] - c) < 1e-6),
  );
});

const text = (list) =>
  Buffer.from(
    Int16Array.from(list, (x) => Math.round(x * 32767)).buffer,
  ).toString("base64");
const arm = () => {
  const names = ["lowerarm", "hand", "middle_01"].flatMap((n) => [
    `${n}_l`,
    `${n}_r`,
  ]);
  const skeleton = names.map((name, i) => ({
    name,
    parent: i < 2 ? -1 : i - 2,
    head: [(i % 2 ? -1 : 1) * [0.3, 0.5, 0.58][i >> 1], 0, 1],
    rest: [0, 0, 0, 1],
    tail: [0, 0, 1],
  }));
  skeleton.push({
    name: "pelvis",
    parent: -1,
    head: [0, 0, 0.8],
    rest: [0, 0, 0, 1],
    tail: [0, 0, 0.9],
  });
  const kit = {
    skeleton,
    joint: Object.fromEntries(skeleton.map((s, i) => [s.name, i])),
  };
  return body_of(kit, new Float32Array(skeleton.flatMap((s) => s.head)));
};

test("hands carry on the line of the arms, whatever the shared movement says", () => {
  const body = arm(),
    s = Math.sin(0.4),
    c = Math.cos(0.4);
  const movement = open_movement({
    schema: "fracto-movement/1",
    name: "bent",
    fps: 30,
    frames: 1,
    rules: [{ rule: "hands_follow_arms" }],
    turns: { hand_l: text([0, s, 0, c]) },
    values: {
      hairWrap: Buffer.from(Int16Array.from([5000]).buffer).toString("base64"),
    },
  });
  const pose = pose_at(body, movement, 0);
  assert.equal(pose.values.hairWrap, 0.5);
  const at = (name) => chain(body, pose.turns, pose.places, body.joint[name]).p;
  const [e, w, k] = ["lowerarm_l", "hand_l", "middle_01_l"].map(at);
  assert.ok(Math.abs(k[2] - w[2]) < 1e-6 && k[0] > w[0] && w[0] > e[0]);
});

test("turning by a quaternion follows the right-hand rule", () => {
  const h = Math.SQRT1_2;
  rotate([0, 0, h, h], [1, 0, 0]).forEach((x, i) =>
    assert.ok(Math.abs(x - [0, 1, 0][i]) < 1e-9),
  );
});

test("the shine of the skin is limited before the light is summed up", () => {
  const shader = {
    fragmentShader:
      "vec3 totalSpecular = a;\nvec3 outgoingLight = totalSpecular;",
  };
  soften_shine(shader);
  assert.match(
    shader.fragmentShader,
    /vec3 totalSpecular = a;[\s\S]*shineMost[\s\S]*totalSpecular \*=[\s\S]*vec3 outgoingLight = totalSpecular;/,
  );
  assert.equal(shader.fragmentShader.match(/vec3 outgoingLight =/g).length, 1);
});

test("the inside of a garment has one dark tone, lining and back of the cloth alike", () => {
  const shade = [1, 0.75, 0.5],
    tone = lining_tone(shade);
  assert.equal(tone[0], 1, "the outside stays as it is");
  assert.ok(Math.abs(shade[2] * tone[2] - INSIDE) < 1e-6);
  assert.ok(tone[1] < 1 && tone[1] > tone[2], "and no step at the edge");
  const sash = lining_tone([0.7, 0.35]);
  assert.ok(Math.abs(sash[0] - 1) < 1e-6 && Math.abs(sash[1] - tone[2]) < 1e-6);
  assert.equal(lining_tone(undefined), null);
  const shader = { fragmentShader: "#include <color_fragment>" };
  dark_inside(shader);
  assert.match(shader.fragmentShader, /!gl_FrontFacing/);
  assert.ok(shader.fragmentShader.includes(INSIDE.toFixed(3)));
});
