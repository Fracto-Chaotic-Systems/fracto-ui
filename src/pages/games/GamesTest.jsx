import { useEffect, useRef, useState } from "react";
import styled from "styled-components";
import AppText from "../../AppText.jsx";
import { MainStyles as styles } from "../../styles/MainStyles.jsx";
import { KEY_GAMES_TEST_TITLE } from "../../text/GamesText.jsx";
import FlightPlanTree from "./FlightPlanTree.jsx";
import useFullScreen from "./useFullScreen.js";
import MeshFlightInteractive from "./meshflight/MeshFlightInteractive.jsx";

const TestPanel = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  max-height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;

  > ${styles.SectionTitle} {
    flex-shrink: 0;
  }
`;

const Workspace = styled.div`
  display: flex;
  flex: 1;
  min-height: 0;
  gap: 1rem;
  > nav {
    width: min(250px, 30%);
  }
`;

const TestContent = styled.div`
  position: relative;
  isolation: isolate;
  min-width: 0;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  background-color: #554e36;
  &:fullscreen {
    width: 100vw;
    height: 100vh;
    flex: none;
  }
`;

// contributors: Mike Hall (design), OpenAI Codex (GPT-6) (flight plans).
export default function GamesTest() {
  const [selection, set_selection] = useState(null);
  const content_ref = useRef(null);
  const screen = useFullScreen(content_ref);
  const [bounds, set_bounds] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      set_bounds({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });
    observer.observe(content_ref.current);
    return () => observer.disconnect();
  }, []);
  return (
    <TestPanel>
      <styles.SectionTitle>
        {AppText.get(KEY_GAMES_TEST_TITLE)}
      </styles.SectionTitle>
      <Workspace>
        <FlightPlanTree
          selected={selection?.destination.code}
          on_select={set_selection}
        />
        <TestContent ref={content_ref}>
          {bounds.width > 0 && bounds.height > 0 && (
            <MeshFlightInteractive
              screen={screen}
              selection={selection}
              width_px={bounds.width}
              height_px={bounds.height}
            />
          )}
        </TestContent>
      </Workspace>
    </TestPanel>
  );
}
