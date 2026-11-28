import { useMemo, useState } from "react";
import CoolTree from "../../utils/ui/CoolTree.jsx";
import AppText from "../../AppText.jsx";
import { INVENTORY_TEXT } from "../../text/GamesText.jsx";
import { build_inventory_asset_tree } from "./InventoryAssetTree.js";
import useInventoryFolders from "./useInventoryFolders.js";
import {
  INVENTORY_ROOT_FOLDER,
  INVENTORY_ROOT_KEY,
  inventory_root_label,
  inventory_root_tree,
  is_inventory_root,
} from "./InventoryRoot.js";
import { INVENTORY_CATALOG_TEXT } from "../../text/GamesText.jsx";
import { InventoryTreeHost } from "./InventoryStyles.jsx";
import AppSettings from "../../AppSettings.jsx";
import { KEY_GAMES_CATALOG_TREE_STATE } from "../../settings/GamesSettings.jsx";
import {
  inventory_tree_collapsed,
  with_inventory_tree_collapsed,
} from "./InventoryTreeState.js";

export default function InventoryAssetTree({
  assets,
  selected,
  on_select,
  category,
  on_folders,
  selected_folder,
  on_folder_select,
  documents = [],
  on_document_open,
  selected_document = null,
}) {
  const organization = useInventoryFolders(category, assets, on_folders);
  const text = (key) => AppText.get(INVENTORY_CATALOG_TEXT[key]);
  const tree = useMemo(
    () => build_inventory_asset_tree(assets, organization.folders, documents),
    [assets, organization.folders, documents],
  );
  // One root element labeled for the catalog type; selecting it opens the
  // details panel, where top-level folders are created.
  const nodes = useMemo(
    () => inventory_root_tree(tree.nodes, inventory_root_label(category)),
    [tree.nodes, category],
  );
  const folder_keys = useMemo(
    () => [INVENTORY_ROOT_KEY, ...tree.folder_keys],
    [tree.folder_keys],
  );
  const folder =
    is_inventory_root(selected_folder) ||
    (selected_folder && tree.folder_keys.includes(`folder:${selected_folder}`))
      ? selected_folder
      : null;
  // Closed folders are remembered per catalog category across visits.
  const [collapsed, set_collapsed_keys] = useState(() =>
    inventory_tree_collapsed(
      AppSettings.get(KEY_GAMES_CATALOG_TREE_STATE),
      category,
    ),
  );
  const set_collapsed = (keys) => {
    set_collapsed_keys(keys);
    AppSettings.on_settings_changed({
      [KEY_GAMES_CATALOG_TREE_STATE]: with_inventory_tree_collapsed(
        AppSettings.get(KEY_GAMES_CATALOG_TREE_STATE),
        category,
        keys,
      ),
    });
  };
  return (
    <>
      {organization.error && (
        <p role="alert">
          {text("folder_error")}{" "}
          <button type="button" onClick={organization.retry}>
            {AppText.get(INVENTORY_TEXT.retry)}
          </button>
        </p>
      )}
      <InventoryTreeHost>
        <CoolTree
          tree_data={nodes}
          hide_single_root={false}
          tree_label={AppText.get(INVENTORY_TEXT.assets)}
          selected_keys={
            is_inventory_root(folder)
              ? [INVENTORY_ROOT_KEY]
              : folder
                ? [`folder:${folder}`]
              : selected_document
                ? [`document:${selected_document}`]
                : selected
                  ? [`asset:${selected}`]
                  : []
          }
          expanded_keys={folder_keys.filter((key) => !collapsed.includes(key))}
          on_expand={(expanded) =>
            set_collapsed(folder_keys.filter((key) => !expanded.includes(key)))
          }
          on_select={(keys, { items }) => {
            const document = items.find((item) => item.metadata?.document_id);
            // Authored components open in the construction stage.
            if (document) {
              on_folder_select(null);
              return on_document_open?.(document.metadata.document_id);
            }
            on_folder_select(
              keys[0] === INVENTORY_ROOT_KEY
                ? INVENTORY_ROOT_FOLDER
                : keys[0]?.startsWith("folder:")
                  ? keys[0].slice(7)
                  : null,
            );
            const asset = items.find((item) => item.isLeaf);
            if (asset) on_select(asset.metadata.asset_id);
          }}
          show_live_description={false}
          root_leaf_margin_left_px={0}
        />
      </InventoryTreeHost>
    </>
  );
}
