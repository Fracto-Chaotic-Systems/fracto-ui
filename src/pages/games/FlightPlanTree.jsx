// contributors: Mike Hall (design), OpenAI Codex (GPT-6) (implementation).
import { useEffect, useMemo, useState } from "react";
import { WORLD_LAYOUTS } from "@fracto/sdk/game/WorldLayouts.js";
import AppText from "../../AppText.jsx";
import { KEY_GAMES_TEST, POPULATION_TEXT } from "../../text/GamesText.jsx";
import CoolTree from "../../utils/ui/CoolTree.jsx";
import { load_population } from "./population/PopulationApi.js";
import { build_population_tree } from "./population/PopulationTree.js";
import {
  PopulationList,
  PopulationTreePane,
  VerdictMark,
} from "./population/PopulationStyles.jsx";

// Keep every flight available even when the docent service is offline.
// Docents rank a world's emblems largest first, with access order breaking ties.
const destinations = new Map();
const individuals = WORLD_LAYOUTS.flatMap(({ world, rings }) =>
  rings.flatMap(({ number, emblems }) =>
    [...emblems]
      .sort((a, b) => b.magnitude - a.magnitude || a.order - b.order)
      .map((entry, index) => {
        destinations.set(entry.code, entry);
        return {
          id: entry.code,
          world,
          place: { number },
          rank: index + 1,
          presides: entry.kind === "inline",
        };
      }),
  ),
);
const text = (key) => AppText.get(POPULATION_TEXT[key]);

export default function FlightPlanTree({ selected, on_select }) {
  const [expanded, set_expanded] = useState(["torch:1", "world:2"]);
  const [reviews, set_reviews] = useState(null);
  useEffect(() => {
    let current = true;
    load_population("docent").then(
      (data) => {
        if (current) set_reviews(data.edits);
      },
      () => {},
    ); // Review marks are optional.
    return () => {
      current = false;
    };
  }, []);
  const tree = useMemo(
    () =>
      build_population_tree(
        { individuals },
        { torch: text("torch"), world: text("world") },
        "all",
        ({ id, presides }) => {
          const verdict = reviews?.[id]?.verdict;
          return (
            <span>
              <VerdictMark
                $verdict={verdict}
                title={
                  reviews ? text(`verdict_${verdict ?? "open"}`) : undefined
                }
              />
              {id}
              {presides && <small>{text("presides")}</small>}
            </span>
          );
        },
      ),
    [reviews],
  );
  const label = AppText.get(KEY_GAMES_TEST);
  return (
    <PopulationList aria-label={label}>
      <PopulationTreePane>
        <CoolTree
          tree_data={tree}
          tree_label={label}
          selected_keys={selected ? [selected] : []}
          expanded_keys={expanded}
          on_expand={set_expanded}
          on_select={([key]) => {
            const destination = destinations.get(key);
            if (destination) on_select({ destination });
            else if (key)
              set_expanded((open) =>
                open.includes(key)
                  ? open.filter((item) => item !== key)
                  : [...open, key],
              );
          }}
          show_live_description={false}
          root_leaf_margin_left_px={0}
          hide_single_root={false}
        />
      </PopulationTreePane>
    </PopulationList>
  );
}
