import { published_variant_document } from "@fracto/sdk/FractoComponentPublication.js";
import { validate_component_document } from "@fracto/sdk/FractoComponentDocument.js";

// Ladybug zoomies is a past decision carried forward by every publish: the
// publication entry holds the variant rebased onto its released scene.
export function play_grass_variant(entry, key) {
  const variant = entry.variants.find((item) => item.key === key);
  if (!variant) throw new Error("unknown_play_grass_variant");
  return variant;
}

export function play_grass_variant_document(base, entry, key) {
  play_grass_variant(entry, key);
  const { document, clip_rates } = published_variant_document(base, entry, key);
  // The streamed player accepts per-object clocks. Resolve the semantic walk
  // multiplier there, preserving the inherited component clock for movement.
  for (const object of document.objects) {
    if (Object.hasOwn(clip_rates, object.id))
      object.animation_speed =
        (object.animation_speed ?? document.animation_speed ?? 1) *
        clip_rates[object.id];
  }
  return validate_component_document(document);
}
