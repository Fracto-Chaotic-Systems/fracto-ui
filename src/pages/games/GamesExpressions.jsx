import { useState } from "react";
import styled from "styled-components";
import AppText from "../../AppText.jsx";
import { MainStyles as styles } from "../../styles/MainStyles.jsx";
import {
  HAND_POSE_TEXT,
  KEY_GAMES_EXPRESSIONS_TITLE,
} from "../../text/GamesText.jsx";
import CoolTabs from "../../utils/ui/CoolTabs.jsx";
import GamesInventory from "./GamesInventory.jsx";
import PoseHands from "./pose/PoseHands.jsx";

const TABS = ["face", "hands"];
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
 * made on a docent by pulling its fingers (root docs/pose-editor-plan.md).
 */
export default function GamesExpressions() {
  const [tab, set_tab] = useState(0);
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
        on_tab_select={set_tab}
        selected_content={
          TABS[tab] === "face" ? (
            <GamesInventory category="expression">
              <styles.SectionTitle>
                {AppText.get(KEY_GAMES_EXPRESSIONS_TITLE)}
              </styles.SectionTitle>
            </GamesInventory>
          ) : (
            <PoseHands />
          )
        }
      />
    </Page>
  );
}
