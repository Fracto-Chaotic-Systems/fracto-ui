import * as THREE from "three";
import {
  colour_of,
  fill_name,
  full_genome,
  hsv,
  normals_of,
  paint,
  shape_of,
  world_base,
} from "./KitGenes.js";
import { brow_shapes, from_lids } from "./KitBrows.js";
import {
  COARSEST,
  FINE,
  HAIR,
  HAIR_EVERY,
  kit_detail,
  thinned,
} from "./KitDetail.js";
import { TUCKS, caruncle_surface } from "./KitCaruncle.js";
import { dense_change } from "./KitFile.js";
import { jaw_moves } from "./KitJaw.js";
import { eyebrow_surface } from "./KitEyebrows.js";
import { nose_of, turned_in } from "./KitGaze.js";
import { set_irises, turn_eyes } from "./KitEyes.js";
import { iris_places, paint_iris, shade_under_lids } from "./KitIris.js";
import { STEPS, heights, lid_shade } from "./KitLidShade.js";
import { grow_hair } from "./KitHair.js";
import { hands_of } from "./KitHand.js";
import { known_shape } from "./KitHandShape.js";
import { hold_things } from "./KitThings.js";
import { draw_wrinkles, wrinkle_places } from "./KitWrinkles.js";
import { half_way, is_half, lid_shapes, whole_of } from "./KitLids.js";
import { lash_surface } from "./KitLashes.js";
import { HAIR_POINTS, smooth } from "./KitMath.js";
import { cloth_of, create_press, press_cloth } from "./KitTouch.js";
import { create_hair_mesh } from "./KitHairMaterial.js";
import {
  draw_mouth,
  flesh_places,
  lip_place,
  lip_shade,
  mouth_back,
  mouth_places,
  shade_mouth,
} from "./KitMouth.js";
import { hang_ties, hold_ties, swing_ties } from "./KitTies.js";
import { draw_smile, smile_places, smile_shapes } from "./KitSmile.js";
import { SWATCH_VALUES, pose_swatch } from "./KitSwatch.js";
import {
  inverse,
  multiply,
  pose_at,
  rotate,
  values_at,
} from "./KitMovement.js";
import { perform_at, places_of } from "./KitScript.js";

const minus = (a, b) => a.map((x, k) => x - b[k]);

/** Joints of one individual: rest turns are the species', places are its own. */
export function body_of(kit, joints) {
  const { skeleton } = kit,
    head = (i) => [0, 1, 2].map((c) => joints[i * 3 + c]);
  const parent = skeleton.map((item) => item.parent),
    rest = skeleton.map((item) => item.rest);
  const local = (get, i) =>
    parent[i] < 0
      ? get(i)
      : rotate(inverse(rest[parent[i]]), minus(get(i), get(parent[i])));
  const rest_place = skeleton.map((_, i) => local(head, i)),
    first = skeleton.map((_, i) => local((j) => skeleton[j].head, i));
  const long = (v) => Math.hypot(...v);
  const reach = skeleton.map((item, i) =>
    ["Root", "pelvis"].includes(item.name)
      ? joints[kit.joint.pelvis * 3 + 2] / skeleton[kit.joint.pelvis].head[2]
      : long(first[i]) > 1e-6
        ? long(rest_place[i]) / long(first[i])
        : 1,
  );
  return {
    joint: kit.joint,
    parent,
    rest,
    head: skeleton.map((_, i) => head(i)),
    rest_turn: rest.map((q, i) =>
      parent[i] < 0 ? q : multiply(inverse(rest[parent[i]]), q),
    ),
    rest_place,
    reach,
    tail: skeleton.map((item, i) =>
      rotate(inverse(item.rest), minus(item.tail, item.head)).map(
        (x) => x * reach[i],
      ),
    ),
  };
}

/** Where every joint is in the character's own space. */
export function place_joints(body, { turns, places }) {
  const p = [],
    q = [];
  turns.forEach((turn, i) => {
    const up = body.parent[i];
    if (up < 0) {
      p.push(places[i]);
      q.push(turn);
    } else {
      const move = rotate(q[up], places[i]);
      p.push(p[up].map((x, k) => x + move[k]));
      q.push(multiply(q[up], turn));
    }
  });
  return { p, q };
}

/**
 * How light the inside of a garment is beside its outside. What one sees in there is for the most part the back
 * of the outer cloth (`dark_inside`); only along the edges there is a lining, which the kit paints half as light
 * (`shade`). `lining_tone` brings that to the same tone, with no step at the edge.
 */
export const INSIDE = 0.2;
export function lining_tone(shade) {
  if (!shade) return null;
  const most = shade.reduce((a, b) => Math.max(a, b), 0) || 1,
    power = Math.log2(1 / INSIDE) - 1; // on top of the half that is painted
  return Float32Array.from(shade, (x) => Math.max(0, x / most) ** power);
}
export function dark_inside(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <color_fragment>",
    `#include <color_fragment>
  // a wrinkle that laps over itself also shows its back, but there the cloth around still looks this way
  if (!gl_FrontFacing) diffuseColor.rgb *= mix(1.0, ${INSIDE.toFixed(3)},
    smoothstep(0.1, -0.15, dot(normalize(vNormal), normalize(vViewPosition))));`,
  );
}

/** Render attributes of one part, seams split, ready to be joined with others. */
function surface(kit, name, shape, genome, world, limit) {
  const part = kit.parts[name],
    { body } = kit.parts,
    shade = shape.shades[name],
    tone = CLOTH.includes(name) ? lining_tone(part.masks?.shade) : null;
  const position = shape.parts[name];
  let { source, index } = part;
  if (limit !== undefined) {
    // the first strands of many: how many is a gene
    const most = limit * part.strand;
    const cut = index.findIndex(
      (_, i) => i % 3 === 0 && source[index[i]] >= most,
    );
    if (cut >= 0) index = index.subarray(0, cut);
  }
  const normal = part.root ? null : normals_of(position, index, source),
    colour = paint(kit, name, genome, world, shape.masks?.[name]),
    n = source.length;
  const out = {
    name,
    count: n,
    source,
    index,
    position: new Float32Array(n * 3),
    normal: new Float32Array(n * 3),
    color: new Float32Array(n * 3),
    uv: shape.uv[name] ?? part.uv ?? new Float32Array(n * 2),
    joints: new Uint8Array(n * 4),
    weights: new Uint8Array(n * 4),
    shared_normal: normal,
  };
  for (let i = 0; i < n; i++) {
    const s = source[i],
      skin = part.root ? part.root[s] : s,
      from = part.root ? body : part,
      nor = part.root ? shape.body_normal : normal;
    for (let c = 0; c < 3; c++) {
      out.position[i * 3 + c] = position[s * 3 + c];
      out.normal[i * 3 + c] = nor[skin * 3 + c];
      out.color[i * 3 + c] = Math.min(
        1,
        Math.max(0, colour[s * 3 + c] * (shade?.[s] ?? 1) * (tone?.[s] ?? 1)),
      );
    }
    for (let c = 0; c < 4; c++) {
      out.joints[i * 4 + c] = from.joints[skin * 4 + c];
      out.weights[i * 4 + c] = from.weights[skin * 4 + c];
    }
  }
  return out;
}

const joined = (list, key, Type) => {
  const out = new Type(list.reduce((sum, item) => sum + item[key].length, 0));
  let at = 0;
  for (const item of list) {
    out.set(item[key], at);
    at += item[key].length;
  }
  return out;
};

const IN_MOUTH = ["body", "teeth", "tongue"];

function geometry_of(kit, surfaces, shape, faces) {
  const geometry = new THREE.BufferGeometry();
  const set = (name, list, size, normalized = false) =>
    geometry.setAttribute(
      name,
      new THREE.BufferAttribute(list, size, normalized),
    );
  set("position", joined(surfaces, "position", Float32Array), 3);
  set("normal", joined(surfaces, "normal", Float32Array), 3);
  set("color", joined(surfaces, "color", Float32Array), 3);
  set("uv", joined(surfaces, "uv", Float32Array), 2);
  set("skinIndex", joined(surfaces, "joints", Uint8Array), 4);
  set("skinWeight", joined(surfaces, "weights", Uint8Array), 4, true);
  const index = [];
  let base = 0;
  for (const item of surfaces) {
    for (const i of item.index) index.push(i + base);
    base += item.count;
  }
  geometry.setIndex(index);
  if (IN_MOUTH.includes(surfaces[0]?.name))
    set(
      "mouthDeep",
      (surfaces[0].name === "body" ? flesh_places : mouth_places)(
        kit.parts[surfaces[0].name],
        surfaces[0],
        base,
      ),
      surfaces[0].name === "body" ? 4 : 1,
    );
  if (!faces) return { geometry, names: [] };
  // -- face shapes: the species' own movement, as strong as this face is large
  const names = [
    ...new Set(
      surfaces.flatMap(({ name }) => [
        ...Object.keys(kit.parts[name].morphs),
        ...(kit.parts[name].root ? Object.keys(kit.parts.body.morphs) : []),
        ...(name === "body" ? Object.keys(shape.moves ?? {}) : []),
      ]),
    ),
  ].filter((name) => faces === true || faces.includes(whole_of(name)));
  const targets = [];
  for (const morph of names) {
    const list = new Float32Array(base * 3);
    let at = 0;
    for (const { name, source, count } of surfaces) {
      const part = kit.parts[name],
        add = (dense, pick, by) => {
          for (let i = 0; i < count; i++) {
            const s = pick(source[i]),
              strength = by ? by[s] : 1;
            for (let c = 0; c < 3; c++)
              list[(at + i) * 3 + c] +=
                dense[s * 3 + c] * strength * shape.scale;
          }
        };
      const lift = shape.moves?.[morph];
      if (lift && (name === "body" || part.root)) {
        // the docents' own way with brows and lids, in place of the model's
        for (let i = 0; i < count; i++) {
          const s = part.root ? part.root[source[i]] : source[i];
          for (let c = 0; c < 3; c++) list[(at + i) * 3 + c] += lift[s * 3 + c];
        }
        at += count;
        continue;
      }
      if (part.morphs[morph])
        add(
          dense_change(part.morphs[morph], part.count),
          (s) => s,
          name === "body" ? shape.gain : null,
        );
      if (part.root && kit.parts.body.morphs[morph])
        add(
          dense_change(kit.parts.body.morphs[morph], kit.parts.body.count),
          (s) => part.root[s],
          shape.gain,
        );
      at += count;
    }
    const target = new THREE.BufferAttribute(list, 3);
    target.name = morph;
    targets.push(target);
  }
  if (targets.length) {
    geometry.morphAttributes.position = targets;
    geometry.morphTargetsRelative = true;
  }
  if (shape.lid_normal && surfaces[0]?.name === "body")
    // how the light changes as a lid shuts, and which shape shuts it (`light_lids`)
    geometry.setAttribute(
      "lidTurn",
      new THREE.BufferAttribute(lid_turn(surfaces[0], shape, names, base), 4),
    );
  if (shape.lid_skin && surfaces[0]?.name === "body")
    for (const [name, attribute] of Object.entries(
      lid_skin(surfaces[0], shape, base),
    ))
      geometry.setAttribute(name, attribute);
  if (shape.smile && surfaces[0]?.name === "body")
    for (const [name, list] of Object.entries(
      smile_places(surfaces[0], shape.smile, names, base),
    ))
      geometry.setAttribute(
        name,
        new THREE.BufferAttribute(list, list.length / base),
      );
  if (shape.wrinkle && surfaces[0]?.name === "body")
    for (const [name, list] of Object.entries(shape.wrinkle(surfaces[0], base)))
      geometry.setAttribute(
        name,
        new THREE.BufferAttribute(list, list.length / base),
      );
  return { geometry, names };
}

function lid_turn({ source, position, count }, { lid_normal }, names, total) {
  const out = new Float32Array(total * 4),
    [left, right] = ["eyeBlinkLeft", "eyeBlinkRight"].map((name) =>
      names.indexOf(name),
    );
  for (let i = 0; i < count; i++) {
    const shape = position[i * 3] > 0 ? left : right;
    if (shape < 0) continue;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = lid_normal[source[i] * 3 + c];
    out[i * 4 + 3] = shape;
  }
  return out;
}

/**
 * Skin that a shut lid brings out from its crease is dark and red in the pictures and in the colours,
 * as it lies in the shade there. `lidClean`: how much of this goes as the lid shuts, and where
 * on the pictures it looks up clear skin instead; `lidTint`: the colour of that clear skin.
 */
function lid_skin(
  { source, color, uv, count },
  { lid_skin: much, clear },
  total,
) {
  const clean = new Float32Array(total * 3),
    tint = new Uint8Array(total * 3),
    at = clear.map((v) => source.indexOf(v));
  for (let i = 0; i < count; i++) {
    const from = at[much.side[source[i]]];
    clean.set([much.by[source[i]], uv[from * 2], uv[from * 2 + 1]], i * 3);
    for (let c = 0; c < 3; c++) tint[i * 3 + c] = color[from * 3 + c] * 255;
  }
  return {
    lidClean: new THREE.BufferAttribute(clean, 3),
    lidTint: new THREE.BufferAttribute(tint, 3, true),
  };
}

function clean_lids(shader) {
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      "#include <common>\nattribute vec3 lidClean;\nattribute vec3 lidTint;\nvarying vec3 vLidClean;\nvarying vec3 vLidTint;",
    )
    .replace(
      "#include <color_vertex>",
      `#include <color_vertex>
  vLidClean = lidClean;
  vLidTint = lidTint;
#ifdef USE_MORPHTARGETS
  vLidClean.x *= smoothstep(0.1, 0.7, morphTargetInfluences[int(lidTurn.w)]);
#else
  vLidClean.x = 0.0;
#endif`,
    );
  // of the picture only the broad tone of the clear skin; a little warmer to the lashes
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "#include <common>",
      "#include <common>\nvarying vec3 vLidClean;\nvarying vec3 vLidTint;",
    )
    .replace(
      "#include <color_fragment>",
      `#include <color_fragment>
#ifdef USE_MAP
  if (vLidClean.x > 0.002) {
    vec3 lidTone = diffuse * vLidTint * textureLod(map, vLidClean.yz, 5.0).rgb;
lidTone *= mix(vec3(0.84, 0.7, 0.67), vec3(1.0), smoothstep(0.0, 0.45, vWrinkle.z));
    // a ball lies under it: less light reaches its sides and the hollow above
    float lidSide = length(vec2((vWrinkle.x + 0.85) / 0.95, max(0.0, vWrinkle.z - 0.45) / 0.65));
    lidTone *= mix(vec3(1.05), vec3(0.8, 0.73, 0.7), smoothstep(0.25, 1.2, lidSide));
    diffuseColor.rgb = mix(diffuseColor.rgb, lidTone, vLidClean.x);
  }
#endif`,
    );
}

/**
 * Skin is not lacquer: where a lamp behind it strikes a ridge at a low angle (a collar bone, the bridge of the nose), the shine grows as bright as
 * the skin itself and looks like a pale stain, most of all on dark skin. It stays below a share of the skin's own light, and takes some of its colour.
 */
export function soften_shine(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    "vec3 outgoingLight =",
    `float shineMost = 0.02 + 0.16 * max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)),
    shineIs = max(totalSpecular.r, max(totalSpecular.g, totalSpecular.b));
  totalSpecular *= shineMost / (shineMost + shineIs) * mix(vec3(1.0), diffuseColor.rgb / max(0.001, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))), 0.45);
  vec3 outgoingLight =`,
  );
}

/** Three.js moves the skin with a face shape, but keeps the light of the skin at rest. */
function light_lids(shader) {
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nattribute vec4 lidTurn;")
    .replace(
      "#include <beginnormal_vertex>",
      `#include <beginnormal_vertex>
#ifdef USE_MORPHTARGETS
  objectNormal = normalize(objectNormal + lidTurn.xyz * morphTargetInfluences[int(lidTurn.w)]);
#endif`,
    );
}

/** A mesh of short hairs from the lists of KitLashes.js or KitEyebrows.js. */
function hairs_geometry({ index, moves, ...lists }) {
  const geometry = new THREE.BufferGeometry(),
    names = Object.keys(moves);
  for (const [name, key, size, normalized = false] of [
    ["position", "position", 3],
    ["normal", "normal", 3],
    ["color", "color", 3],
    ["uv", "uv", 2],
    ["skinIndex", "joints", 4],
    ["skinWeight", "weights", 4, true],
  ])
    geometry.setAttribute(
      name,
      new THREE.BufferAttribute(lists[key], size, normalized),
    );
  geometry.setIndex(index);
  if (names.length) {
    geometry.morphAttributes.position = names.map((name) => {
      const target = new THREE.BufferAttribute(moves[name], 3);
      target.name = name;
      return target;
    });
    geometry.morphTargetsRelative = true;
  }
  return { geometry, names };
}

function lit_alike(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <normal_fragment_begin>",
    "#include <normal_fragment_begin>\n  normal = normalize(vNormal);",
  );
}
/** Textures and materials, shared by every individual made from the kit. */
export function create_kit_materials(kit, file_url, on_load) {
  const loader = new THREE.TextureLoader(),
    textures = new Map(),
    materials = new Map();
  const texture = (name, colour) => {
    if (!textures.has(name)) {
      const item = loader.load(
        file_url(`${name}.jpg`),
        () => on_load?.(),
        undefined,
        () => on_load?.("texture_failed"),
      );
      item.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      item.wrapS = item.wrapT = THREE.RepeatWrapping;
      item.anisotropy = 4;
      textures.set(name, item);
    }
    return textures.get(name);
  };
  return {
    get(name, genome) {
      const rule = kit.materials[name],
        map = rule.map && fill_name(rule.map, kit, genome),
        normal = rule.normal && fill_name(rule.normal, kit, genome),
        key = `${name}|${map}|${normal}`;
      if (!materials.has(key)) {
        const Kind = rule.clearcoat
          ? THREE.MeshPhysicalMaterial
          : THREE.MeshStandardMaterial;
        const material = new Kind({
          roughness: rule.roughness,
          vertexColors: true,
          side: rule.double ? THREE.DoubleSide : THREE.FrontSide,
          ...(map ? { map: texture(map, true) } : {}),
          ...(normal ? { normalMap: texture(normal, false) } : {}),
          ...(rule.clearcoat ? { clearcoat: rule.clearcoat } : {}),
        });
        if (normal) material.normalScale.setScalar(rule.strength ?? 1);
        // both faces of a strand are lit like the skin it grows from
        if (rule.double) material.onBeforeCompile = lit_alike;
        if (name === "skin")
          material.onBeforeCompile = (shader) => {
            soften_shine(shader);
            light_lids(shader);
            draw_smile(shader);
            draw_wrinkles(shader);
            clean_lids(shader); // last, so that the wrinkles are drawn over it
            const at = lip_place(kit.parts.body) * 2;
            draw_mouth(
              shader,
              at < 0 ? [0, 0] : kit.parts.body.uv.subarray(at, at + 2),
            );
          };
        materials.set(key, material);
      }
      return materials.get(key);
    },
    /** Cloth of one docent, which gives way where a finger touches it (`create_press`); whoever asks for it disposes of it. */
    cloth(genome, pressed) {
      const own = this.get("cloth", genome).clone();
      own.onBeforeCompile = (shader) => {
        if (own.side === THREE.DoubleSide) {
          lit_alike(shader);
          dark_inside(shader);
        }
        press_cloth(shader, pressed);
      };
      return own;
    },
    /** The same cloth for the lights: else it would throw a shadow into its own dimple. */
    cloth_shade(pressed) {
      const own = new THREE.MeshDepthMaterial();
      own.onBeforeCompile = (shader) => press_cloth(shader, pressed);
      return own;
    },
    /** Teeth or tongue of one docent, whose lip shades them; whoever asks for it disposes of it. */
    in_mouth(name, genome, lips) {
      const own = this.get(name, genome).clone();
      shade_mouth(own, lips);
      return own;
    },
    /** Of one docent's caruncles: wet flesh, its colour in the vertices, under its lids. */
    moist(eyes, still) {
      const own = new THREE.MeshStandardMaterial({
        roughness: 0.28,
        vertexColors: true,
      });
      if (eyes && still) shade_under_lids(own, eyes, still);
      return own;
    },
    /** Eyes of one docent, whose lids shade them; whoever asks for it disposes of it. */
    eyes(genome, lids) {
      const shared = this.get("eyes", genome),
        kind = fill_name(kit.materials.eyes.map ?? "", kit, genome),
        own = shared.clone();
      if (shared.map) paint_iris(own, kind.replace("eye_", ""), lids);
      return own;
    },
    dispose() {
      for (const item of [...textures.values(), ...materials.values()])
        item.dispose();
    },
  };
}

const STILL = { frames: 1, fps: 30, turns: [], places: [], values: [] };
const LEAD = 0.14; // seconds by which the swatch is ahead of the other hair
const CLOTH = ["bodice", "skirt", "capri", "sash"];
const MESHES = [
  { name: "skin", parts: ["body"] },
  { name: "cloth", parts: CLOTH },
  { name: "eyes", parts: ["eyes"] },
  { name: "teeth", parts: ["teeth"] },
  { name: "tongue", parts: ["tongue"] },
  { name: "strands", parts: ["bodyhair"] },
];

/** Skin vertices on which the species has its brows. */
const brow_skin = ({ masks }) =>
  Array.from(masks.brow ?? [], (x, i) => (x > 0.02 ? i : -1)).filter(
    (i) => i >= 0,
  );

/** How the irises are set between the lids (`set_irises`), from these as they are at rest. */
function irises_of(kit, shape, { centres, place, pupil }) {
  const lines = kit.lash_lines,
    skin = shape.parts.body;
  if (!lines || centres.length < 2) return { size: 1, lifts: [] };
  const height = (name, eye) => {
    const out = new Float32Array(STEPS);
    heights(
      lines[name].map((v) =>
        place(
          centres[eye].map((c, k) => skin[v * 3 + k] - c),
          eye,
        ),
      ),
      out,
      0,
    );
    return out[(STEPS - 1) / 2];
  };
  return set_irises(
    ["l", "r"].map((side, eye) => ({
      lower: height(`lower_${side}`, eye),
      upper: height(`upper_${side}`, eye),
    })),
    pupil,
  );
}

/** Work on the kit's rougher versions; see `kit_detail`. */
export const detail_of = (kit) => kit_detail(kit, MESHES);

const RETREAT = 0.0045; // metres, with the eyes shut
const smoothly = (t) => t * t * (3 - 2 * t);

/**
 * One individual, assembled from the kit and a genome.
 * `faces`: which face shapes it carries; all, none (false), or a list of names. Each takes
 * memory, so a character in a crowd gets only those it needs.
 * `things`: the models of what it may hold (`create_things`).
 */
export function create_character(
  kit,
  materials,
  { id, world, genes },
  { faces = true, things = null } = {},
) {
  const genome = full_genome(kit, genes),
    shape = shape_of(kit, genome, id),
    body = body_of(kit, shape.joints);
  body.hands = hands_of(kit, body, shape.parts.body);
  // what a hand can come to lie on (../pose/SignPose.js)
  body.skin = ["body", "bodice", "skirt"].map((part) => shape.parts[part]);
  body.cloth = cloth_of(kit, shape.parts); // and what gives way under it (KitTouch.js)
  const press = create_press(body);
  for (const [side, hand] of Object.entries(body.hands ?? {}))
    hand.known = (name) => known_shape(kit, name, side);
  shape.body_normal = normals_of(
    shape.parts.body,
    kit.parts.body.index,
    kit.parts.body.source,
  );
  if (faces) {
    const lids =
      shape.lids &&
      lid_shapes(
        kit,
        shape,
        shape.body_normal,
        (genome["brow.width"] ?? 0) / 1000,
      );
    shape.lid_normal = lids?.normal;
    shape.lid_skin = lids?.skin;
    shape.clear = lids?.clear;
    shape.wrinkle =
      lids &&
      ((skin, total) => wrinkle_places(skin, lids.places, genome, id, total));
    shape.moves = lids?.moves ?? {};
    Object.assign(
      shape.moves,
      brow_shapes(
        shape.parts.body,
        shape.body_normal,
        brow_skin(kit.parts.body),
        genome[kit.height.gene] / 1.3,
        kit.lash_lines &&
          from_lids(shape.parts.body, kit.parts.body, [
            ...kit.lash_lines.upper_l,
            ...kit.lash_lines.upper_r,
          ]),
      ),
    );
    shape.smile = smile_shapes(kit, shape, shape.body_normal, genome.age);
    Object.assign(shape.moves, jaw_moves(kit, shape), shape.smile?.moves);
  }
  const eyebrows = eyebrow_surface(kit, genome, shape, id, faces);
  if (eyebrows) shape.masks = { body: { brow: eyebrows.shade } };
  const root = new THREE.Group();
  root.name = id;
  root.rotation.x = -Math.PI / 2; // the kit is in Blender's axes, z up
  const bones = kit.skeleton.map((item) => {
    const bone = new THREE.Bone();
    bone.name = item.name;
    return bone;
  });
  bones.forEach((bone, i) => {
    const up = body.parent[i];
    (up < 0 ? root : bones[up]).add(bone);
  });
  const rest_inverse = body.head.map((p, i) =>
    new THREE.Matrix4()
      .compose(
        new THREE.Vector3(...p),
        new THREE.Quaternion(...body.rest[i]),
        new THREE.Vector3(1, 1, 1),
      )
      .invert(),
  );
  // the ends of the sash have joints that are not the species' but follow from its movement
  const ties = shape.parts.sash
      ? hang_ties(kit, shape.parts.sash, bones.length)
      : [],
    tie_bones = ties.flatMap(({ line }, which) =>
      line.slice(1).map((_, k) => {
        const bone = new THREE.Bone();
        bone.name = `sash_end_${which + 1}_0${k + 1}`;
        rest_inverse.push(
          new THREE.Matrix4().makeTranslation(...line[k].map((x) => -x)),
        );
        root.add(bone);
        return bone;
      }),
    ),
    swinging = ties.length ? swing_ties(body, ties) : null;
  const skeleton = new THREE.Skeleton([...bones, ...tie_bones], rest_inverse);
  const meshes = [],
    limits = {};
  for (const [name, { count, all }] of Object.entries(kit.strands))
    limits[name] = Math.round(
      (kit.parts[name].count / kit.parts[name].strand) *
        Math.min(1, genome[count] / all),
    );
  let cloth_normal, skin, eye_material, moist, eyes, lid_edges, lips;
  const in_mouth = [];
  let cloth_material, cloth_shade;
  const add_mesh = (name, material, { geometry, names }) => {
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.userData.names = names;
    root.add(mesh);
    mesh.bind(skeleton, new THREE.Matrix4());
    meshes.push(mesh);
  };
  for (const { name, parts } of MESHES) {
    const surfaces = parts
      .filter((part) => kit.parts[part] && limits[part] !== 0)
      .map((part) => surface(kit, part, shape, genome, world, limits[part]));
    for (const item of surfaces)
      if (item.name === "sash") hold_ties(ties, item, shape.parts.sash);
    if (name === "cloth") cloth_normal = surfaces[0].shared_normal;
    const made = geometry_of(
      kit,
      surfaces,
      shape,
      faces && name !== "cloth" && name !== "eyes",
    );
    if (name === "eyes" && surfaces.length) {
      const centres = ["eye_l", "eye_r"]
        .map((eye) => kit.joint[eye])
        .filter((j) => j !== undefined)
        .map((j) => Array.from(shape.joints.subarray(j * 3, j * 3 + 3)));
      let iris = iris_places(surfaces[0], centres, genome, id);
      const { size, lifts } = irises_of(kit, shape, iris);
      if (lifts.some((by) => by > 0)) {
        turn_eyes(
          surfaces[0],
          centres,
          iris.frames,
          lifts.map((by) => by * iris.wide),
        );
        for (const key of ["position", "normal"])
          made.geometry.attributes[key].array.set(surfaces[0][key]);
        iris = iris_places(surfaces[0], centres, genome, id, size);
      }
      made.geometry.setAttribute(
        "iris",
        new THREE.BufferAttribute(iris.places, 4),
      );
      // where they look at rest, for whatever they are to look at (`KitGaze.js`)
      body.sight = iris.frames.map(({ ahead }) => ahead);
      body.nose = nose_of(kit, shape.parts.body);
      body.eyes = undefined;
      if (skin) lid_edges = lid_shade(kit, body, skin.mesh, skin.source, iris);
      eye_material = materials.eyes(genome, lid_edges);
      eyes = iris;
    }
    add_mesh(
      name,
      name === "eyes" && eye_material
        ? eye_material
        : lips && IN_MOUTH.includes(name)
          ? in_mouth[in_mouth.push(materials.in_mouth(name, genome, lips)) - 1]
          : name === "cloth"
            ? (cloth_material = materials.cloth(genome, press.uniforms))
            : materials.get(name, genome),
      made,
    );
    if (name === "cloth")
      meshes.at(-1).customDepthMaterial = cloth_shade = materials.cloth_shade(
        press.uniforms,
      );
    if (surfaces[0]?.name === "body")
      skin = { mesh: meshes.at(-1), source: surfaces[0].source };
    if (skin && !lips) {
      lips = lip_shade(kit, skin.mesh, skin.source);
      const back = mouth_back(made.geometry, kit.parts.body, skin.source);
      if (back.index.count) {
        in_mouth.push(
          new THREE.MeshBasicMaterial({
            color: 0x120403,
            side: THREE.BackSide,
          }),
        );
        add_mesh("mouth", in_mouth.at(-1), {
          geometry: back,
          names: made.names,
        });
      }
    }
  }
  const lashes = lash_surface(kit, genome, shape, id, faces);
  if (lashes)
    add_mesh(
      "lashes",
      materials.get("strands", genome),
      hairs_geometry(lashes),
    );
  const caruncles = caruncle_surface(kit, genome, shape, id, faces);
  if (caruncles) {
    moist = materials.moist(eyes, lid_edges?.still);
    add_mesh("caruncles", moist, hairs_geometry(caruncles));
  }
  if (eyebrows)
    add_mesh(
      "eyebrows",
      materials.get("strands", genome),
      hairs_geometry(eyebrows),
    );
  // -- head hair
  const part = kit.parts.body,
    hue = 0;
  const hair = grow_hair(
    kit,
    genome,
    {
      position: shape.parts.body,
      normal: shape.body_normal,
      template: part.template,
      index: part.index,
      source: part.source,
      masks: part.masks,
      ground: shape.ground,
      scale: shape.scale,
      cloth: { position: shape.parts.bodice, normal: cloth_normal },
    },
    id,
  );
  const bright = kit.hair.swatches?.colour ?? { s: 1, v: 1 };
  const drawn = create_hair_mesh(hair, {
    swatch_seed: hair.swatch?.seed ?? 0,
    swatch_colour: hsv(
      kit.pattern_hue[world_base(world)] ?? 30,
      bright.s,
      bright.v,
    ),
    hair_colour: colour_of(
      { hsv: ["hair.h", "hair.s", "hair.v"] },
      genome,
      hue,
    ),
    skin_colour: colour_of(
      { hsv: ["skin.h", "skin.s", "skin.v"] },
      genome,
      hue,
    ),
  });
  root.add(drawn.mesh);
  drawn.mesh.matrixAutoUpdate = false;

  const hands = things && hold_things(kit, body, bones, world, things);

  // -- rougher versions for when it stands further away
  const detail = detail_of(kit),
    whole = new Map(meshes.map((mesh) => [mesh.name, mesh.geometry.index])),
    pieces = {
      strands: limits.bodyhair,
      lashes: lashes?.pieces,
      eyebrows: eyebrows?.pieces,
      caruncles: caruncles?.pieces,
    },
    thin = new Map();
  /** The triangles of one mesh at a level; null: not drawn. */
  const index_of = (name, at) => {
    if (at === 0) return whole.get(name);
    if (!FINE[name]) return detail.index(name, at);
    if (!FINE[name][at] || !pieces[name]) return null;
    const key = `${name} ${at}`;
    if (!thin.has(key))
      thin.set(
        key,
        new THREE.BufferAttribute(
          thinned(whole.get(name).array, pieces[name], FINE[name][at]),
          1,
        ),
      );
    return thin.get(key);
  };
  let level = 0,
    away = false,
    costs = null,
    skipped = Infinity; // frames since the hair was worked out
  const head = kit.joint.head,
    held = new THREE.Matrix4(), // undoes the place of the head when it was
    here = new THREE.Matrix4(),
    one = new THREE.Vector3(1, 1, 1);
  const hair_pose = hair_on_body(kit, body, hair, genome);

  const lids = [
    ["eye_l", "eyeBlinkLeft"],
    ["eye_r", "eyeBlinkRight"],
  ].flatMap(([name, shut]) => {
    const joint = kit.joint[name];
    if (joint === undefined) return [];
    const back = rotate(inverse(body.rest[body.parent[joint]]), [0, 1, 0]);
    return [{ joint, shut, back: new THREE.Vector3(...back) }];
  });
  const character = {
    id,
    root,
    genome,
    body,
    hair,
    height: genome[kit.height.gene],
    value_names: [
      ...new Set([
        ...meshes.flatMap((mesh) =>
          mesh.userData.names.filter(
            (name) => !is_half(name) && !TUCKS.includes(name),
          ),
        ),
        ...Object.keys(hair.moves),
        ...(hair.swatch ? SWATCH_VALUES : []),
      ]),
    ],
    /**
     * Shows a pose: joints from a movement, plus values of face, hair and swatch (0 to 1).
     * `extra` is added to them: what a conversation asks of the face and the swatch.
     * `soon`: the values a moment from now, which the swatch already answers to.
     * `alive`: seconds that run on past the end of a movement, for the swatch.
     * `clings`: the ends of the sash stay on the skirt (`KitTies.js`).
     */
    show(pose, extra = {}, alive = 0, soon = pose.values, clings = false) {
      const with_extra = (given) => {
        const values = { ...given };
        for (const [name, value] of Object.entries(extra))
          values[name] = Math.min(1, Math.max(0, (values[name] ?? 0) + value));
        return values;
      };
      const values = with_extra(pose.values);
      bones.forEach((bone, i) => {
        bone.quaternion.set(...pose.turns[i]);
        bone.position.set(...pose.places[i]);
      });
      hands?.show(pose.holds);
      if (away) return;
      press.follow(pose);
      // a ball draws back a little as its lid closes over it
      for (const { joint, shut, back } of lids) {
        const by = values[shut] ?? 0;
        if (by > 0)
          bones[joint].position.addScaledVector(back, smoothly(by) * RETREAT);
      }
      if (caruncles?.tuck)
        turned_in(body, pose.turns).forEach((by, eye) => {
          values[TUCKS[eye]] = caruncles.tuck(eye, by);
        });
      for (const mesh of meshes)
        mesh.userData.names.forEach((name, i) => {
          mesh.morphTargetInfluences[i] = is_half(name)
            ? half_way(values[whole_of(name)] ?? 0)
            : (values[name] ?? 0);
        });
      const placed = place_joints(body, pose);
      lid_edges?.follow(placed);
      lips?.follow();
      swinging?.follow(placed, alive, clings).forEach(({ p, q }, i) => {
        tie_bones[i].position.set(...p);
        tie_bones[i].quaternion.set(...q);
      });
      here.compose(
        new THREE.Vector3(...placed.p[head]),
        new THREE.Quaternion(...placed.q[head]),
        one,
      );
      if (++skipped >= HAIR_EVERY[level]) {
        skipped = 0;
        held.copy(here).invert();
        hair_pose(drawn, placed, values, with_extra(soon), alive);
      }
      // in between it goes along with the head
      if (skipped) drawn.mesh.matrix.multiplyMatrices(here, held);
      else drawn.mesh.matrix.identity();
      drawn.mesh.matrixWorldNeedsUpdate = true;
      drawn.light(values.swatchGlow ?? 0, values.swatchSparkle ?? 0, alive);
    },
    play(movement, seconds, extra, alive = seconds) {
      if (movement)
        this.show(
          pose_at(body, movement, seconds, alive),
          extra,
          alive,
          values_at(movement, seconds + LEAD, alive + LEAD),
          movement.cycle || movement.clings,
        );
      else this.show(pose_at(body, STILL, 0), extra, alive);
    },
    /** Triangles at every level, from full to coarsest, or null while they are worked out. */
    get costs() {
      if (!costs && detail.ready)
        costs = HAIR.map(
          (some, at) =>
            drawn.triangles(some) +
            meshes.reduce(
              (sum, { name }) => sum + (index_of(name, at)?.count ?? 0) / 3,
              0,
            ),
        );
      return costs;
    },
    get full_cost() {
      return (
        drawn.triangles(HAIR[0]) +
        [...whole.values()].reduce((sum, { count }) => sum + count / 3, 0)
      );
    },
    /** Draws it at a level of detail (`LEVEL_ERRORS`), once the kit's levels are there. */
    detail(next) {
      const to = detail.ready ? Math.min(COARSEST, Math.max(0, next)) : 0;
      if (to === level) return;
      level = to;
      skipped = Infinity;
      for (const mesh of meshes) {
        const index = index_of(mesh.name, level);
        mesh.visible = !!index;
        if (index) mesh.geometry.setIndex(index);
      }
      drawn.detail(HAIR[level]);
    },
    get level() {
      return level;
    },
    /** Out of sight only its joints move, so that it is known where it is. */
    out_of_sight(value) {
      if (away && !value) {
        skipped = Infinity;
        swinging?.still();
      }
      away = value;
    },
    /** The hair exactly as it should be at the next pose. */
    refresh() {
      skipped = Infinity;
    },
    /** What it holds; null, if it was made without things. */
    hands,
    /** Its joints, as they are drawn. */
    bones,
    /** Where its hips are, in the world, as last drawn. */
    middle: (into) =>
      into.setFromMatrixPosition(bones[kit.joint.pelvis].matrixWorld),
    /** How far ahead of the pedestal a script goes, in metres: [least, most]. */
    reach(script) {
      const ahead = places_of(body, script).map(({ move }) => -move[1]);
      return [Math.min(...ahead), Math.max(...ahead)];
    },
    /** A moment of a script. Returns what `perform_at` says, such as the light. */
    perform(script, seconds, extra, alive = seconds) {
      const now = perform_at(body, script, seconds, LEAD);
      if (now.pose) this.show(now.pose, extra, alive, now.soon);
      return now;
    },
    dispose() {
      hands?.dispose();
      for (const mesh of meshes) {
        // the rougher lists belong to the kit, and others still draw them
        mesh.geometry.setIndex(whole.get(mesh.name));
        mesh.geometry.dispose();
      }
      eye_material?.dispose();
      cloth_material?.dispose();
      cloth_shade?.dispose();
      moist?.dispose();
      for (const material of in_mouth) material.dispose();
      drawn.dispose();
      skeleton.dispose();
      root.removeFromParent();
    },
  };
  character.play(null, 0);
  return character;
}

/** Long hair is held by the head above the collar and rests on the body below it. */
function hair_on_body(kit, body, hair, genome) {
  const { locks, rest, moves, swatch } = hair,
    part = kit.parts.body,
    rows = locks.length;
  const size = genome.stature / 1.3,
    chin = body.head[kit.joint.neck_01][2] + 0.05 * size,
    collar = body.head[kit.joint.clavicle_l][2],
    chest = kit.joint.spine_03;
  const hold = locks.map(({ vertex }) =>
    [0, 1, 2, 3]
      .map((c) => [
        part.joints[vertex * 4 + c],
        part.weights[vertex * 4 + c] / 255,
      ])
      .filter(([, w]) => w > 0.01),
  );
  const m = new Float32Array(9),
    now = Object.fromEntries(
      Object.entries(rest).map(([key, list]) => [key, list.slice()]),
    );
  return (drawn, { p, q }, values, soon, alive) => {
    const active = Object.entries(moves).filter(
      ([name]) => values[name] > 0.0005,
    );
    // how each joint has turned and moved since rest
    const turn = q.map((is, i) => multiply(is, inverse(body.rest[i])));
    const moved = (i, v) => {
      const r = rotate(turn[i], minus(v, body.head[i]));
      return r.map((x, k) => x + p[i][k]);
    };
    const { data } = drawn,
      width = HAIR_POINTS * 4;
    // the hair as it moves by itself, on a head at rest
    now.points.set(rest.points);
    now.normals.set(rest.normals);
    now.clump.set(rest.clump);
    now.lie.set(rest.lie);
    for (const [name, state] of active)
      for (const key of Object.keys(now))
        for (let i = 0; i < now[key].length; i++)
          now[key][i] += state[key][i] * values[name];
    if (swatch) {
      // the hair that is won is a moment ahead of the hair that was given
      const from = swatch.first * HAIR_POINTS * 3;
      for (let i = from; i < from + HAIR_POINTS * 3; i++) {
        now.points[i] = rest.points[i];
        for (const [name, state] of Object.entries(moves))
          if (soon[name] > 0.0005)
            now.points[i] += state.points[i] * soon[name];
      }
      pose_swatch(swatch, now.points, now.normals, soon, alive);
    }
    for (let row = 0; row < rows; row++) {
      const loose =
          swatch && row >= swatch.first && row < swatch.first + swatch.count,
        clump = loose ? 0 : now.clump[row],
        lie = loose ? 0 : Math.min(1, Math.max(0, now.lie[row]));
      const at = row * 3 * width,
        w = hold[row];
      for (let s = 0; s < HAIR_POINTS; s++) {
        const k = (row * HAIR_POINTS + s) * 3,
          v = [0, 1, 2].map((c) => now.points[k + c]),
          n = [0, 1, 2].map((c) => now.normals[k + c]);
        const low = 1 - smooth(collar, chin, loose ? v[2] : rest.points[k + 2]);
        const out = [0, 0, 0],
          nor = [0, 0, 0];
        const add = (j, share) => {
          if (share <= 0) return;
          const a = moved(j, v),
            b = rotate(turn[j], n);
          for (let c = 0; c < 3; c++) {
            out[c] += a[c] * share;
            nor[c] += b[c] * share;
          }
        };
        let sum = 0;
        for (const [, share] of w) sum += share;
        for (const [j, share] of w) add(j, (share / sum) * (1 - low));
        add(chest, low);
        data.set(out, at + s * 4);
        data[at + s * 4 + 3] = clump;
        data.set(nor, at + width + s * 4);
        data[at + width + s * 4 + 3] = lie;
      }
      // how the root itself has turned, for what stands off the guide
      const [x, y, z, r] = turn[w[0]?.[0] ?? kit.joint.head];
      m.set([
        1 - 2 * (y * y + z * z),
        2 * (x * y + z * r),
        2 * (x * z - y * r),
        2 * (x * y - z * r),
        1 - 2 * (x * x + z * z),
        2 * (y * z + x * r),
        2 * (x * z + y * r),
        2 * (y * z - x * r),
        1 - 2 * (x * x + y * y),
      ]);
      for (let c = 0; c < 3; c++)
        data.set(m.subarray(c * 3, c * 3 + 3), at + width * 2 + c * 4);
    }
    drawn.touch();
  };
}
