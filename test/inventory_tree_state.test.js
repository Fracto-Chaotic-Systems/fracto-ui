import assert from "node:assert/strict";
import test from "node:test";
import {
  INVENTORY_TREE_STATE_DEFAULT,
  inventory_tree_collapsed,
  with_inventory_tree_collapsed,
} from "../src/pages/games/InventoryTreeState.js";

test("closed folders are remembered per catalog category", () => {
  let state = INVENTORY_TREE_STATE_DEFAULT;
  assert.deepEqual(inventory_tree_collapsed(state, "media"), []);
  state = with_inventory_tree_collapsed(state, "media", ["folder:tv screens"]);
  state = with_inventory_tree_collapsed(state, "material", [
    "root",
    "folder:terrain",
    "folder:terrain",
  ]);
  assert.deepEqual(inventory_tree_collapsed(state, "media"), ["folder:tv screens"]);
  assert.deepEqual(inventory_tree_collapsed(state, "material"), [
    "root",
    "folder:terrain",
  ]);
  assert.deepEqual(inventory_tree_collapsed(state, "area"), []);
  state = with_inventory_tree_collapsed(state, "media", []);
  assert.deepEqual(inventory_tree_collapsed(state, "media"), []);
  assert.deepEqual(inventory_tree_collapsed(state, "material").length, 2);
});

test("damaged or foreign stored values fall back to all folders open", () => {
  for (const stored of [null, "x", { schema_version: 2 }, { schema_version: 1, collapsed: [] }])
    assert.deepEqual(inventory_tree_collapsed(stored, "media"), []);
  assert.deepEqual(
    inventory_tree_collapsed(
      { schema_version: 1, collapsed: { media: ["folder:a", 3, "", null] } },
      "media",
    ),
    ["folder:a"],
  );
  const many = Array.from({ length: 700 }, (_, i) => `folder:${i}`);
  assert.equal(
    inventory_tree_collapsed(
      with_inventory_tree_collapsed(null, "media", many),
      "media",
    ).length,
    500,
  );
});
