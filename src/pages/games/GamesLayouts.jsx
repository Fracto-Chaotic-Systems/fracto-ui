import { useMemo, useState } from "react";
import styled from "styled-components";
import { WORLD_LAYOUTS } from "@fracto/sdk/game/WorldLayouts.js";
import AppSettings from "../../AppSettings.jsx";
import AppText from "../../AppText.jsx";
import { KEY_GAMES_LAYOUTS_SELECTION } from "../../settings/GamesSettings.jsx";
import { MainStyles as styles } from "../../styles/MainStyles.jsx";
import {
  KEY_GAMES_LAYOUTS_TITLE,
  LAYOUTS_TEXT,
} from "../../text/GamesText.jsx";
import CoolTree from "../../utils/ui/CoolTree.jsx";
import LayoutDiagram, { LayoutLegend } from "./layouts/LayoutDiagram.jsx";
import { layout_room_count } from "./layouts/LayoutGeometry.js";
import {
  build_layouts_tree,
  find_layout,
  layout_world_for_selection,
  layout_world_from_key,
  layout_world_key,
} from "./layouts/LayoutsTree.js";

const LayoutsPanel = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;

  > ${styles.SectionTitle} {
    flex-shrink: 0;
  }
`;

const LayoutsWorkspace = styled.div`
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 0.75rem;
  padding: 0.75rem 1rem 0.5rem;
  box-sizing: border-box;
`;

const LayoutsTreePane = styled.div`
  flex: 0 0 220px;
  min-height: 0;
  overflow: hidden;
`;

const LayoutsLegend = styled.div`
  flex-shrink: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  margin-top: 0.5rem;
  font-size: 0.85rem;

  > span {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }
`;

const LayoutsMain = styled.div`
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
`;

const LayoutsCaption = styled.p`
  margin: 0 0 0.5rem;
  flex-shrink: 0;
`;

const LayoutsDiagramHost = styled.div`
  flex: 1;
  min-height: 0;
  border: 1px solid #bdc9cc;
  border-radius: 6px;
  overflow: hidden;
`;

/**
 * Plan layouts of the torch rooms, one per torch world. The data is generated in the
 * root repository (game/worlds/build_manifest.py) and read through the SDK. The tree
 * will also hold plans for side rooms and challenge areas under each world.
 */
export default function GamesLayouts() {
  const text = (key) => AppText.get(LAYOUTS_TEXT[key]);
  const tree = useMemo(
    () => build_layouts_tree(WORLD_LAYOUTS, AppText.get(LAYOUTS_TEXT.world)),
    [],
  );
  // The selection is a display setting, remembered per browser.
  const [world, set_world] = useState(() =>
    layout_world_for_selection(
      WORLD_LAYOUTS,
      AppSettings.get(KEY_GAMES_LAYOUTS_SELECTION),
    ),
  );
  const select_world = (next) => {
    set_world(next);
    AppSettings.on_settings_changed({
      [KEY_GAMES_LAYOUTS_SELECTION]: layout_world_key(next),
    });
  };
  const layout = find_layout(WORLD_LAYOUTS, world);
  return (
    <LayoutsPanel>
      <styles.SectionTitle>
        {AppText.get(KEY_GAMES_LAYOUTS_TITLE)}
      </styles.SectionTitle>
      <LayoutsWorkspace>
        <LayoutsTreePane>
          <CoolTree
            tree_data={tree}
            tree_label={text("tree")}
            selected_keys={world === null ? [] : [layout_world_key(world)]}
            expanded_keys={[]}
            on_expand={() => {}}
            on_select={(keys) => {
              const next = layout_world_from_key(keys[0]);
              if (next !== null) select_world(next);
            }}
            show_live_description={false}
            root_leaf_margin_left_px={0}
          />
        </LayoutsTreePane>
        <LayoutsMain>
          {layout && (
            <>
              <LayoutsCaption>
                <strong>
                  {text("world")} {layout.world}
                </strong>
                {" · "}
                {layout.numbers.join(", ")}
                {" · "}
                {layout_room_count(layout)} {text("rooms")}
                <br />
                {text("axis")} {text("halves")}
              </LayoutsCaption>
              <LayoutsDiagramHost>
                <LayoutDiagram layout={layout} />
              </LayoutsDiagramHost>
              <LayoutsLegend>
                <LayoutLegend />
              </LayoutsLegend>
            </>
          )}
        </LayoutsMain>
      </LayoutsWorkspace>
    </LayoutsPanel>
  );
}
