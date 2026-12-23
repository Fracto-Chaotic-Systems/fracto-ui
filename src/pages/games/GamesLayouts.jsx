import { useMemo, useState } from "react";
import styled from "styled-components";
import FractoColors from "@fracto/sdk/FractoColors.js";
import { WORLD_LAYOUTS } from "@fracto/sdk/game/WorldLayouts.js";
import AppSettings from "../../AppSettings.jsx";
import AppText from "../../AppText.jsx";
import {
  KEY_GAMES_LAYOUTS_SELECTION,
  KEY_GAMES_LAYOUTS_TREE_STATE,
} from "../../settings/GamesSettings.jsx";
import { MainStyles as styles } from "../../styles/MainStyles.jsx";
import {
  KEY_GAMES_LAYOUTS_TITLE,
  LAYOUTS_TEXT,
} from "../../text/GamesText.jsx";
import CoolTree from "../../utils/ui/CoolTree.jsx";
import LayoutDiagram, {
  LayoutLegend,
  RingDiagram,
} from "./layouts/LayoutDiagram.jsx";
import LayoutEmblem from "./layouts/LayoutEmblem.jsx";
import { render_pattern_block } from "../study/StudyUtils.jsx";
import {
  is_reflection,
  layout_room_count,
  plan_metres,
} from "./layouts/LayoutGeometry.js";
import {
  build_layouts_tree,
  emblem_key,
  resolve_layout_selection,
  ring_emblems_in_order,
  ring_key,
  selection_ancestors,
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
  flex: 0 0 300px;
  min-height: 0;
  overflow: hidden;
`;

// The main area: the drawing (or renderings) on the left, text on the right.
const LayoutsMain = styled.div`
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  gap: 0.75rem;
`;

const LayoutsDiagramHost = styled.div`
  flex: 1;
  min-width: 0;
  min-height: 0;
  border: 1px solid #bdc9cc;
  border-radius: 6px;
  overflow: hidden;
`;

const LayoutsNotes = styled.aside`
  flex: 0 0 ${(props) => props.$width_px}px;
  min-height: 0;
  overflow: auto;
  line-height: 1.45;

  h2 {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0 0 0.75rem;
    font-size: 1.9rem;
    line-height: 1.2;
  }
  p {
    margin: 0 0 0.75rem;
  }
`;

const LayoutsLegend = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  font-size: 0.9rem;

  > span {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
`;

const LayoutsTable = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;

  th,
  td {
    padding: 0.25rem 0.4rem;
    text-align: left;
    border-bottom: 1px solid #dde4e6;
  }
  td:first-child,
  th:first-child,
  td:last-child,
  th:last-child {
    text-align: right;
  }
  tbody tr {
    cursor: pointer;
  }
  tbody tr:hover,
  tbody tr:focus-visible {
    background: #eef3f4;
  }
`;

const LayoutsDetail = styled.div`
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: auto;

  h2 {
    margin: 0 0 0.5rem;
    font-size: 1.2rem;
  }
  h3 {
    margin: 1rem 0 0.5rem;
    font-size: 1rem;
  }
  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 0.15rem 1rem;
    margin: 0;
  }
  dt {
    color: #555555;
  }
  dd {
    margin: 0;
  }
`;

const TITLE_BLOCK_PX = 30;

const text = (key) => AppText.get(LAYOUTS_TEXT[key]);
// A length of the plan as a diameter, in metres at the working scale.
const diameter_text = (layout, radius) =>
  `${plan_metres(layout, 2 * radius).toFixed(1)} m (${Math.round(2 * radius)} ${text("units")})`;
const label_text = (emblem) => emblem.label.replace("'", "′");
const kind_text = (emblem) =>
  is_reflection(emblem) ? `${emblem.kind}, ${text("reflected")}` : emblem.kind;

// The whole torch room, with the notes and the key to the drawing beside it.
function TorchView({ layout, on_select }) {
  return (
    <>
      <LayoutsDiagramHost>
        <LayoutDiagram
          layout={layout}
          on_ring={(ring) => on_select(ring_key(layout.world, ring.number))}
          on_emblem={(ring, emblem) =>
            on_select(emblem_key(layout.world, ring.number, emblem.label))
          }
        />
      </LayoutsDiagramHost>
      <LayoutsNotes $width_px={300}>
        <h2>
          {text("torch")} {render_pattern_block(layout.world, TITLE_BLOCK_PX)}
        </h2>
        <p>
          {text("worlds")}: {layout.numbers.join(", ")}
          <br />
          {layout_room_count(layout)} {text("rooms")}
          <br />
          {text("room_diameter")}: {diameter_text(layout, layout.plan.wall)}
        </p>
        <p>{text("scale_note")}</p>
        <p>{text("axis")}</p>
        <p>{text("halves")}</p>
        <p>{text("docent_rule")}</p>
        <p>{text("drill")}</p>
        <LayoutsLegend>
          <LayoutLegend hue={FractoColors.pattern_hue(layout.world)} />
        </LayoutsLegend>
      </LayoutsNotes>
    </>
  );
}

// One world's ring alone, with its emblems listed in their order of access.
function RingView({ selection, on_select }) {
  const { layout, number, ring } = selection;
  if (!ring)
    return (
      <LayoutsDetail>
        <h2>
          {text("world")} {number}
        </h2>
        <p>{text("no_ring")}</p>
      </LayoutsDetail>
    );
  const pick = (emblem) =>
    on_select(emblem_key(layout.world, number, emblem.label));
  return (
    <>
      <LayoutsDiagramHost>
        <RingDiagram
          layout={layout}
          ring={ring}
          on_emblem={(_, emblem) => pick(emblem)}
        />
      </LayoutsDiagramHost>
      <LayoutsNotes $width_px={460}>
        <h2>
          {text("world")} {render_pattern_block(number, TITLE_BLOCK_PX)}
        </h2>
        <p>
          {text("torch")} {layout.world} · {text("tier")} {ring.tier} ·{" "}
          {ring.emblems.length} {text("rooms")}
          <br />
          {text("ring_diameter")}: {diameter_text(layout, ring.radius)}
        </p>
        <LayoutsTable>
          <caption>{text("access_order")}</caption>
          <thead>
            <tr>
              <th>{text("order")}</th>
              <th>{text("label")}</th>
              <th>{text("name")}</th>
              <th>{text("kind")}</th>
              <th>{text("magnitude")}</th>
            </tr>
          </thead>
          <tbody>
            {ring_emblems_in_order(ring).map((emblem) => (
              <tr
                key={emblem.label}
                tabIndex={0}
                onClick={() => pick(emblem)}
                onKeyDown={(event) => event.key === "Enter" && pick(emblem)}
              >
                <td>{emblem.order}</td>
                <td>{label_text(emblem)}</td>
                <td>{emblem.name}</td>
                <td>{kind_text(emblem)}</td>
                <td>{Number(emblem.magnitude).toPrecision(3)}</td>
              </tr>
            ))}
          </tbody>
        </LayoutsTable>
      </LayoutsNotes>
    </>
  );
}

// One emblem: its facts, then the renderings of its destination.
function EmblemView({ selection }) {
  const { layout, number, emblem } = selection;
  return (
    <LayoutsDetail>
      <h2>
        {label_text(emblem)} · {emblem.name}
      </h2>
      <dl>
        <dt>{text("torch")}</dt>
        <dd>{layout.world}</dd>
        <dt>{text("world")}</dt>
        <dd>{number}</dd>
        <dt>{text("order")}</dt>
        <dd>{emblem.order}</dd>
        <dt>{text("kind")}</dt>
        <dd>{kind_text(emblem)}</dd>
        <dt>{text("magnitude")}</dt>
        <dd>{Number(emblem.magnitude).toPrecision(6)}</dd>
        <dt>{text("core_point")}</dt>
        <dd>
          {emblem.core.x}, {emblem.core.y}
        </dd>
      </dl>
      <LayoutEmblem layout={layout} number={number} emblem={emblem} />
    </LayoutsDetail>
  );
}

/**
 * Plan layouts of the torch rooms, to drill down from a room to a ring to an emblem.
 * The tree is Torch / World (ring) / Emblem; the main area shows the selected level.
 * The data is generated in the root repository (game/worlds/build_manifest.py) and read
 * through the SDK.
 */
export default function GamesLayouts() {
  const tree = useMemo(
    () =>
      build_layouts_tree(WORLD_LAYOUTS, {
        torch: text("torch"),
        world: text("world"),
      }),
    [],
  );
  // The selection and the open branches are display settings, remembered per browser.
  const [selection, set_selection] = useState(() =>
    resolve_layout_selection(
      WORLD_LAYOUTS,
      AppSettings.get(KEY_GAMES_LAYOUTS_SELECTION),
    ),
  );
  const [expanded, set_expanded_keys] = useState(() => [
    ...new Set([
      ...(AppSettings.get(KEY_GAMES_LAYOUTS_TREE_STATE)?.expanded ?? []),
      ...selection_ancestors(selection),
    ]),
  ]);
  const set_expanded = (keys) => {
    set_expanded_keys(keys);
    AppSettings.on_settings_changed({
      [KEY_GAMES_LAYOUTS_TREE_STATE]: { expanded: keys },
    });
  };
  const select = (key) => {
    const next = resolve_layout_selection(WORLD_LAYOUTS, key);
    set_selection(next);
    AppSettings.on_settings_changed({
      [KEY_GAMES_LAYOUTS_SELECTION]: next.key,
    });
    const missing = selection_ancestors(next).filter(
      (ancestor) => !expanded.includes(ancestor),
    );
    if (missing.length) set_expanded([...expanded, ...missing]);
  };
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
            selected_keys={[selection.key]}
            expanded_keys={expanded}
            on_expand={set_expanded}
            on_select={(keys) => keys[0] && select(keys[0])}
            show_live_description={false}
            root_leaf_margin_left_px={0}
          />
        </LayoutsTreePane>
        <LayoutsMain>
          {selection.kind === "torch" && (
            <TorchView layout={selection.layout} on_select={select} />
          )}
          {selection.kind === "ring" && (
            <RingView selection={selection} on_select={select} />
          )}
          {selection.kind === "emblem" && (
            <EmblemView key={selection.key} selection={selection} />
          )}
        </LayoutsMain>
      </LayoutsWorkspace>
    </LayoutsPanel>
  );
}
