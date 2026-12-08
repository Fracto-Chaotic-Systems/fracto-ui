import AppText from "../../AppText.jsx";
import { INVENTORY_CATALOG_TEXT } from "../../text/GamesText.jsx";

// Selecting the tree's root element selects this reserved path. "/" can never be
// a catalog folder (folders have no empty segments), so a root selection stays
// truthy and distinct from "no folder selected" (null).
export const INVENTORY_ROOT_FOLDER = "/";
export const INVENTORY_ROOT_KEY = "root";
export const is_inventory_root = (folder) => folder === INVENTORY_ROOT_FOLDER;

/** "media root", "materials root", "characters root", "components root" or "areas root". */
export const inventory_root_label = (category) =>
  AppText.get(INVENTORY_CATALOG_TEXT[`root_${category}`]);

/** The asset tree under one root element labeled for its catalog type. */
export const inventory_root_tree = (nodes, label) => [
  { key: INVENTORY_ROOT_KEY, title: label, isLeaf: false, children: nodes },
];
