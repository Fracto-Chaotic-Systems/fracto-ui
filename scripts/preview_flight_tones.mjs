import { decode_flight_mesh } from "../src/pages/games/meshflight/MeshFlightDecode.js";
import { level_palettes, coordinates, map_tones } from "./flight_tones.mjs";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import process from "node:process";
import { same_inventory_revision } from "@fracto/sdk/terrain/Revision.js";

const host = process.argv[2] ?? "98";
if (!["98", "182"].includes(host)) throw Error("Choose lab origin 98 or 182");
const origin = "http://10.0.0." + host + ":3000";
async function get(path) {
  const r = await fetch(origin + "/api/tiles/" + path, {
    headers: { Origin: origin },
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  if (!r.ok) throw Error(path + " HTTP " + r.status);
  return r;
}
const summary = await (await get("mesh_inventory")).json();
const results = { flat: [], blended: [] },
  records = [];
const stats = () => ({ edges: 0, grey: [], pattern: [] });
const totals = stats();
function compare(a, b, vertical, level) {
  if (!b) return;
  for (const s of [totals, level]) s.edges++;
  for (let t = 0; t < 256; t++) {
    const i = vertical ? 65280 + t : 256 * t + 255,
      j = vertical ? t : 256 * t;
    const p = a.patterns[i];
    if (
      p === -2147483648 ||
      p === -1 ||
      p !== b.patterns[j] ||
      a.iterations[i] !== b.iterations[j] ||
      a.iterations[i] < 0
    )
      continue;
    const deltas = ["tones", "flat", "blended"].map((k) =>
      Math.abs(a[k][i] - b[k][j]),
    );
    for (const s of [totals, level])
      s[p === 0 ? "grey" : "pattern"].push(deltas);
  }
}
function report(label, s) {
  for (const name of ["grey", "pattern"]) {
    const pairs = s[name];
    console.log(
      label,
      s.edges,
      name,
      pairs.length,
      ["stored", "flat", "blended"].map((k, i) => {
        const v = pairs.map((a) => a[i]).sort((a, b) => a - b);
        return [
          k,
          v.filter((n) => n > 0).length,
          (v.reduce((a, b) => a + b, 0) / v.length).toFixed(3),
          v[Math.floor(0.95 * v.length)],
          v.at(-1),
        ];
      }),
    );
  }
}
for (const level of [3, 4, 5]) {
  const tiles = new Map(),
    byPosition = new Map(),
    batch = [];
  for (const x of level === 5 ? [-1, 1] : [0]) {
    const plan = await (
      await get(
        "mesh_terrain?" +
          new URLSearchParams({
            focal_point_x: x,
            focal_point_y: x ? 1 : 0,
            scope: x ? 2 : 4,
            aspect_ratio: 1,
            minimum_resolution: level === 3 ? 2048 : 4096,
          }),
      )
    ).json();
    if (!same_inventory_revision(plan, summary) || plan.level !== level)
      throw Error("Unexpected terrain revision or level");
    for (const { short_code, sha256 } of plan.tiles)
      batch.push({ short_code, sha256, namespace: summary.namespace });
  }
  batch.sort((a, b) => a.short_code.localeCompare(b.short_code));
  const count = summary.levels.find((l) => l.level === level);
  if (
    !batch.length ||
    batch.length !== count.ready ||
    count.ready !== count.total
  )
    throw Error("Incomplete level");
  const queue = batch.slice();
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (queue.length) {
        const record = queue.pop(),
          bytes = await (
            await get("meshes/" + record.short_code)
          ).arrayBuffer();
        const { patterns, iterations, tones } = await decode_flight_mesh(
          bytes,
          record,
        );
        tiles.set(record.short_code, { patterns, iterations, tones });
      }
    }),
  );
  if (tiles.size !== batch.length) throw Error("Duplicate flight record");
  const palettes = level_palettes(tiles, level);
  for (const record of batch) {
    const tile = tiles.get(record.short_code);
    Object.assign(tile, map_tones(tile, palettes(record.short_code)));
    byPosition.set(coordinates(record.short_code).join("/"), tile);
    records.push(record);
    for (const mode of Object.keys(results)) results[mode].push(tile[mode]);
  }
  const metrics = stats();
  for (const [code, tile] of tiles) {
    const [x, y] = coordinates(code);
    compare(tile, byPosition.get(x + 1 + "/" + y), false, metrics);
    compare(tile, byPosition.get(x + "/" + (y + 1)), true, metrics);
  }
  report(level, metrics);
}
report("All", totals);
const after = await (await get("mesh_inventory")).json();
if (
  after.inventory_epoch !== summary.inventory_epoch ||
  after.revision !== summary.revision ||
  after.namespace !== summary.namespace
)
  throw Error("Inventory changed");
for (const [mode, blocks] of Object.entries(results)) {
  const bytes = gzipSync(Buffer.concat(blocks));
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  writeFileSync("flight-" + mode + ".local", bytes);
  writeFileSync(
    "flight-" + mode + "-index.local",
    JSON.stringify({ records, sha256 }),
  );
  console.log(mode, bytes.length, sha256);
}
