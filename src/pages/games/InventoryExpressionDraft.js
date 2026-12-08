import { ARKIT_BLENDSHAPES } from "@fracto/sdk/FractoExpressionCatalog.js";

// The character last chosen for expression previews, kept while the page is open.
let chosen_character = null;
export const remember_character = (id) => {
  chosen_character = id;
};

/** Weights rounded for the catalog (at most 4 decimals), zeros removed. */
export function expression_draft(family, weights) {
  const kept = Object.fromEntries(
    ARKIT_BLENDSHAPES.filter((name) => weights[name] > 0).map((name) => [
      name,
      Math.round(Math.min(1, weights[name]) * 10000) / 10000,
    ]),
  );
  const count = Object.keys(kept).length;
  return {
    schema_version: 1,
    rig: "arkit52",
    family:
      count === 0 ? "neutral" : family === "neutral" ? "other" : family,
    weights: kept,
  };
}

/** The character to preview on: the last one chosen, else a concierge, else the first. */
export function default_character(characters) {
  return (
    characters.find((item) => item.id === chosen_character) ||
    characters.find((item) => /concierge/i.test(item.name)) ||
    characters[0] ||
    null
  );
}

