import { useState } from "react";
import styled from "styled-components";
import AppSettings from "../../AppSettings.jsx";
import AppText from "../../AppText.jsx";
import { MainStyles as styles } from "../../styles/MainStyles.jsx";
import {
  HAND_POSE_TEXT,
  KEY_GAMES_EXPRESSIONS_TITLE,
} from "../../text/GamesText.jsx";
import { KEY_GAMES_EXPRESSIONS_TAB } from "../../settings/GamesSettings.jsx";
import CoolTabs from "../../utils/ui/CoolTabs.jsx";
import GamesInventory from "./GamesInventory.jsx";
import PoseHands from "./pose/PoseHands.jsx";
import PoseSigns from "./pose/PoseSigns.jsx";

const TABS = ["face", "hands", "signs"];
const Page = styled.div`
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  padding: 0.5rem 0.5rem 0;
`;
const TabButton = styled.button`
  all: unset;
  cursor: pointer;
  &:focus-visible {
    outline: 2px solid #427e8a;
  }
`;

/**
 * What docents and other characters say without words. "Face": expressions in the shared catalog, recipes of ARKit
 * face-shape weights, previewed on a character from the characters catalog, with variants. "Hands": shapes of the hand,
 * made on a docent by pulling its fingers (root docs/pose-editor-plan.md). "Signs": the vocabulary of the docents, made on one that is
 * seen from the hips up (root ADR-0043).
 */
export default function GamesExpressions() {
  const [tab, set_tab] = useState(() =>
    Math.max(0, TABS.indexOf(AppSettings.get(KEY_GAMES_EXPRESSIONS_TAB))),
  );
  const open = (next) => {
    set_tab(next);
    AppSettings.on_settings_changed({
      [KEY_GAMES_EXPRESSIONS_TAB]: TABS[next],
    });
  };
  return (
    <Page>
      <CoolTabs
        fill_height
        labels={TABS.map((name, i) => (
          <TabButton
            key={name}
            type="button"
            role="tab"
            aria-selected={i === tab}
          >
            {AppText.get(HAND_POSE_TEXT[`tab_${name}`])}
          </TabButton>
        ))}
        tab_index={tab}
        on_tab_select={open}
        selected_content={
          TABS[tab] === "face" ? (
            <GamesInventory category="expression">
              <styles.SectionTitle>
                {AppText.get(KEY_GAMES_EXPRESSIONS_TITLE)}
              </styles.SectionTitle>
            </GamesInventory>
          ) : TABS[tab] === "hands" ? (
            <PoseHands />
          ) : (
            <PoseSigns />
          )
        }
      />
    </Page>
  );
}
