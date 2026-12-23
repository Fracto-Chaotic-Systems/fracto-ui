// Isolated replay from checksum-addressed, previously downloaded compact v2 files.
// Retain their original source digests. This measures rendering, not source provenance.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { decode_terrain_gzip_v2 } from "@fracto/sdk/terrain/MeshV2.js";
import { encode_window_mesh } from "@fracto/sdk/terrain/Cache.js";
import { TERRAIN_MESH_PROFILE_V3 as profile } from "@fracto/sdk/terrain/Profile.js";
import {
  tone_layout_v3,
  window_hashes_v3,
} from "@fracto/sdk/terrain/Window.js";
const [input, output] = process.argv.slice(2);
const sha = (b) => createHash("sha256").update(b).digest("hex");
const records = JSON.parse(readFileSync(path.join(input, "records.json")));
mkdirSync(output);
const result = [];
for (const level of [3, 4, 5]) {
  const tiles = new Map();
  let source_generation;
  for (const record of records.filter((r) => r.short_code.length === level)) {
    const { short_code: code, sha256 } = record;
    if (!/^[01][0-3]+$/.test(code) || !/^[a-f0-9]{64}$/.test(sha256))
      throw Error("Invalid record");
    const bytes = readFileSync(path.join(input, sha256));
    if (sha(bytes) !== sha256) throw Error("Checksum mismatch");
    const { metadata, patterns, iterations } =
      await decode_terrain_gzip_v2(bytes);
    source_generation ??= metadata.source_generation;
    if (
      metadata.short_code !== code ||
      metadata.namespace !== record.namespace ||
      source_generation !== metadata.source_generation ||
      tiles.has(code)
    )
      throw Error("Mixed sources");
    tiles.set(code, {
      patterns,
      iterations,
      source_sha256: metadata.source_sha256,
    });
  }
  for (const [short_code, center] of tiles) {
    const { slots, bounds } = tone_layout_v3(short_code);
    let neighbor_mask = 0;
    for (const [i, s] of slots.entries()) {
      if (!s || !tiles.has(s.short_code)) slots[i] = null;
      else {
        s.source_sha256 = tiles.get(s.short_code).source_sha256;
        neighbor_mask |= 1 << i;
      }
    }
    const metadata = {
      profile,
      source_generation,
      short_code,
      source_sha256: center.source_sha256,
      bounds,
      slots,
      neighbor_mask,
    };
    Object.assign(metadata, await window_hashes_v3(metadata));
    const { compressed } = encode_window_mesh({ metadata, tiles });
    const sha256 = sha(compressed);
    writeFileSync(path.join(output, sha256), compressed);
    result.push({ short_code, sha256, namespace: metadata.namespace });
  }
  console.log(level, tiles.size);
}
writeFileSync(path.join(output, "records.json"), JSON.stringify(result));
