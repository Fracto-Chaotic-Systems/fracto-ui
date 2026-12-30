import { add_change } from "./KitFile.js";
import { round_lobes } from "./KitEars.js";
import { set_hands } from "./KitHandShape.js";
import { arch_of, lay_lips } from "./KitLipArc.js";
import { slim_thighs, tuck_arms, tuck_legs } from "./KitLegs.js";
import { free_lip } from "./KitNose.js";
import { soften_cheeks } from "./KitSmile.js";
import { raise_teeth } from "./KitTeeth.js";
import { round_eyes } from "./KitEyes.js";
import { round_lids } from "./KitLids.js";
import { tie_sash } from "./KitSash.js";

const AT_REST = 0.35; // so far the lips at rest lie along the arch of the teeth; in a smile they do wholly

/** The torch world a number belongs to: factors of two removed (12 → 3). */
export function world_base(number) {
  let n = number;
  while (n > 0 && n % 2 === 0) n /= 2;
  return n;
}

/** A complete genome: the species' own values, then this individual's. */
export function full_genome(kit, genes = {}) {
  const out = { ...kit.constants };
  for (const gene of kit.genes) {
    const value = genes[gene.name];
    if (gene.choices)
      out[gene.name] = gene.choices.includes(value) ? value : gene.value;
    else {
      const number = Number.isFinite(value) ? value : gene.value;
      out[gene.name] = Math.min(gene.range[1], Math.max(gene.range[0], number));
    }
  }
  return out;
}

/** How much of each sample of a gene a value calls for: [[sample, weight]]. */
export function gene_weights(gene, samples, value) {
  if (gene.choices)
    return samples.filter((item) => item.value === value).map((s) => [s, 1]);
  const at = [{ value: gene.value, sample: null }]
    .concat(samples.map((sample) => ({ value: sample.value, sample })))
    .sort((a, b) => a.value - b.value);
  let i = at.findIndex((item) => item.value >= value);
  i = Math.min(at.length - 1, Math.max(1, i < 0 ? at.length - 1 : i));
  const a = at[i - 1],
    b = at[i],
    t = (value - a.value) / (b.value - a.value);
  return [
    [a.sample, 1 - t],
    [b.sample, t],
  ].filter(([sample, weight]) => sample && weight !== 0);
}

/**
 * Shape of one individual: positions per part, joints, expression strength. `id`: whose; what is
 * chance and not in the genes, such as how the sash was tied, goes by it.
 */
export function shape_of(kit, genome, id = "") {
  const own = Object.entries(kit.parts);
  const parts = Object.fromEntries(
      own.map(([name, part]) => [name, Float32Array.from(part.position)]),
    ),
    uv = {},
    joints = new Float32Array(kit.skeleton.flatMap((item) => item.head)),
    gain = new Float32Array(kit.parts.body.count).fill(1),
    ground = kit.parts.body.ground?.slice(); // for the hair, see KitHair.js
  for (const [name, samples] of Object.entries(kit.changes))
    for (const [sample, weight] of gene_weights(
      kit.gene[name],
      samples,
      genome[name],
    )) {
      for (const [part, change] of Object.entries(sample.parts))
        add_change(parts[part], change, weight);
      for (const [part, change] of Object.entries(sample.uv)) {
        uv[part] ??= Float32Array.from(kit.parts[part].uv);
        add_change(uv[part], change, weight, 2);
      }
      if (sample.ground && ground) add_change(ground, sample.ground, weight);
      if (sample.gain) add_change(gain, sample.gain, weight, 1);
      if (sample.joints) add_change(joints, sample.joints, weight);
    }
  set_hands(kit, parts.body, joints, genome);
  tuck_legs(kit, parts, joints);
  slim_thighs(kit, parts, joints);
  tuck_arms(kit, parts, joints);
  // Strands go where the skin they are rooted on has gone.
  const { body } = parts,
    first = kit.parts.body.position;
  for (const [name, part] of own)
    if (part.root)
      for (let i = 0; i < part.count; i++)
        for (let c = 0; c < 3; c++) {
          const at = part.root[i] * 3 + c;
          parts[name][i * 3 + c] += body[at] - first[at];
        }
  // Round eyeballs, before anything is scaled.
  const shades = tie_sash(kit, parts, id);
  if (parts.eyes) {
    const centres = kit.skeleton.flatMap(({ name }, i) =>
      name === "eye_l" || name === "eye_r"
        ? [Array.from(joints.subarray(i * 3, i * 3 + 3))]
        : [],
    );
    if (centres.length)
      shades.eyes = round_eyes(parts.eyes, centres, !!kit.lash_lines);
  }
  round_lobes(kit, parts.body);
  free_lip(kit, parts.body);
  raise_teeth(kit, parts);
  lay_lips(kit.parts.body, arch_of(parts.teeth), parts.body, 1, {
    much: AT_REST,
  });
  soften_cheeks(kit, parts.body);
  const lids = parts.eyes && round_lids(kit, parts.body, parts.eyes, joints);
  // Stand on the ground, at this individual's height.
  let low = Infinity,
    high = -Infinity;
  const tall = parts[kit.height.part];
  for (let i = 2; i < tall.length; i += 3) {
    low = Math.min(low, tall[i]);
    high = Math.max(high, tall[i]);
  }
  const scale = genome[kit.height.gene] / (high - low);
  for (const list of [
    ...Object.values(parts),
    joints,
    ...(lids ? [lids.before] : []),
  ])
    for (let i = 0; i < list.length; i += 3) {
      list[i] *= scale;
      list[i + 1] *= scale;
      list[i + 2] = (list[i + 2] - low) * scale;
    }
  if (lids) {
    lids.size *= scale;
    lids.far = lids.far.map((d) => d * scale);
  }
  return { parts, uv, joints, gain, scale, shades, lids, ground };
}

/** HSV (hue in degrees) to linear RGB. */
export function hsv(h, s, v) {
  const S = Math.min(1, Math.max(0, s)),
    V = Math.min(1, Math.max(0, v)),
    H = (((h % 360) + 360) % 360) / 60;
  return [5, 3, 1].map((n) => {
    const k = (n + H) % 6,
      c = V - V * S * Math.max(0, Math.min(k, 4 - k, 1));
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
}

export const years_of = (kit, genome) =>
  kit.years.find(([, below]) => below === null || genome.age < below)[0];

/** Fills names in braces: "skin_{years}", "eye_{eye.texture}". */
export const fill_name = (name, kit, genome) =>
  name.replace(/\{([^}]+)\}/g, (_, key) =>
    key === "years" ? years_of(kit, genome) : genome[key],
  );

function amount(value, genome, hue) {
  if (typeof value === "number") return value;
  if (typeof value === "string")
    return value[0] === "@" ? hue + Number(value.slice(1) || 0) : genome[value];
  const x = genome[value.gene];
  return value.poly.reduceRight((sum, factor) => sum * x + factor, 0);
}

export function colour_of(rule, genome, hue) {
  if (rule.hsv)
    return hsv(...rule.hsv.map((item) => amount(item, genome, hue)));
  const by = rule.times ? amount(rule.times, genome, hue) : 1;
  return rule.rgb.map((c) => c * by);
}

/**
 * Paints a part: its colour layers in order, one linear RGB per vertex. `own_masks`: this
 * individual's, in place of the species'.
 */
export function paint(kit, name, genome, world, own_masks = {}) {
  const { count, colours } = kit.parts[name],
    masks = { ...kit.parts[name].masks, ...own_masks };
  const out = new Float32Array(count * 3).fill(1);
  if (!colours) return out;
  const hue = kit.pattern_hue[world_base(world)] ?? 30;
  for (const layer of colours) {
    const mask = layer.mask ? masks[fill_name(layer.mask, kit, genome)] : null,
      three = mask?.length === count * 3,
      by = amount(layer.amount ?? 1, genome, hue),
      rgb = layer.color
        ? colour_of(layer.color, genome, hue)
        : (layer.rgb ?? [1, 1, 1]);
    for (let i = 0; i < count; i++)
      for (let c = 0; c < 3; c++) {
        const k = i * 3 + c,
          m = mask ? mask[three ? k : i] : 1;
        if (layer.op === "fill") out[k] = rgb[c];
        else if (layer.op === "add") out[k] += rgb[c] * m;
        else if (layer.op === "multiply")
          out[k] *= layer.rgb ? 1 + (rgb[c] - 1) * m : m;
        else {
          const a = Math.min(1, Math.max(0, m * by));
          // "tint" shades what is there; "mix" lays the colour over it
          out[k] =
            out[k] * (1 - a) + (layer.op === "tint" ? out[k] : 1) * rgb[c] * a;
        }
      }
  }
  return out;
}

/** Vertex normals on the shared vertices, so texture seams stay invisible. */
export function normals_of(position, index, source) {
  const out = new Float32Array(position.length);
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => source[index[t + k]] * 3);
    const ux = position[b] - position[a],
      uy = position[b + 1] - position[a + 1],
      uz = position[b + 2] - position[a + 2],
      vx = position[c] - position[a],
      vy = position[c + 1] - position[a + 1],
      vz = position[c + 2] - position[a + 2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const at of [a, b, c]) for (let k = 0; k < 3; k++) out[at + k] += n[k];
  }
  for (let i = 0; i < out.length; i += 3) {
    const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1;
    out[i] /= l;
    out[i + 1] /= l;
    out[i + 2] /= l;
  }
  return out;
}
