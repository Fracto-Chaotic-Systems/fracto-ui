import { useEffect, useRef, useState } from "react";
import styled from "styled-components";
import AppText from "../../AppText.jsx";
import { MainStyles as styles } from "../../styles/MainStyles.jsx";
import { KEY_GAMES_TEST_TITLE } from "../../text/GamesText.jsx";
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

const TestContent = styled.div`
  position: relative;
  isolation: isolate;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  background-color: #554e36;
`;

/**
 * Development page for game features that are not ready for the play page.
 * First feature: GPU flight over cached terrain meshes
 * (root docs/mesh-flight-plan.md). The play page stays unchanged meanwhile.
 */
export default function GamesTest() {
  const content_ref = useRef(null);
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
      <TestContent ref={content_ref}>
        {bounds.width > 0 && bounds.height > 0 && (
          <MeshFlightInteractive
            width_px={bounds.width}
            height_px={bounds.height}
          />
        )}
      </TestContent>
    </TestPanel>
  );
}
