import { same_inventory_revision } from "@fracto/sdk/terrain/Revision.js";
import { stored_digest } from "../../assets/WindowMeshReader.js";

// The ordinary flight catalog omits incomplete L5 quartets. They still
// contribute to the tone windows, so check both half-world plans as well.
export function validate_tone_index(catalog, plans, records) {
  const { namespace, inventory_epoch, inventory_revision } = catalog.plan;
  const expected = new Map(catalog.records);
  for (const plan of plans) {
    if (
      plan.level !== 5 ||
      !same_inventory_revision(catalog.plan, {
        ...plan,
        revision: plan.inventory_revision,
      }) ||
      plan.namespace !== namespace ||
      plan.inventory_epoch !== inventory_epoch ||
      plan.inventory_revision !== inventory_revision
    )
      throw Error("Tone inventory changed");
    for (const tile of plan.tiles) {
      const prior = expected.get(tile.short_code);
      if (prior && prior.sha256 !== tile.sha256)
        throw Error("Inconsistent flight tile");
      expected.set(tile.short_code, tile);
    }
  }
  if (records.length !== expected.size) throw Error("Incomplete tone preview");
  for (const r of records) {
    if (
      !expected.has(r.short_code) ||
      r.namespace !== namespace ||
      expected.get(r.short_code).sha256 !== r.sha256
    )
      throw Error("Stale tone preview");
    expected.delete(r.short_code);
  }
}

export async function preview_tones(
  api,
  catalog,
  mode,
  signal,
  request = fetch,
) {
  if (catalog.plan.profile?.version !== 2) throw Error("Preview requires v2");
  if (!["flat", "blended"].includes(mode)) throw Error("Unknown preview mode");
  const options = { signal, cache: "no-store" };
  const read = async (suffix) => {
    const response = await request(
      "/flight-" + mode + suffix + ".local",
      options,
    );
    if (!response.ok) throw Error("Missing tone preview");
    return response;
  };
  const [index, archive, ...plans] = await Promise.all([
    read("-index").then((r) => r.json()),
    read("").then((r) => r.arrayBuffer()),
    ...[-1, 1].map((x) =>
      api.mesh_terrain(
        {
          focal_point_x: x,
          focal_point_y: 1,
          scope: 2,
          aspect_ratio: 1,
          minimum_resolution: 4096,
        },
        options,
      ),
    ),
  ]);
  validate_tone_index(catalog, plans, index.records);
  if (stored_digest(archive) !== index.sha256)
    throw Error("Changed tone archive");
  const stream = new Blob([archive])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  if (bytes.length !== index.records.length * 65536)
    throw Error("Invalid tone archive");
  return new Map(
    index.records.map(({ short_code }, i) => [
      short_code,
      bytes.subarray(i * 65536, (i + 1) * 65536),
    ]),
  );
}
