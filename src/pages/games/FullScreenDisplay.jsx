import { useEffect, useState } from "react";
import styled from "styled-components";
import Switch from "@mui/material/Switch";
import AppText from "../../AppText.jsx";
import {
  KEY_GAMES_PLAY_FULL_SCREEN_ERROR,
  KEY_GAMES_PLAY_FULL_SCREEN_LABEL,
  KEY_GAMES_PLAY_FULL_SCREEN_UNAVAILABLE,
} from "../../text/GamesText.jsx";
import SettingsDrawer from "./SettingsDrawer.jsx";
import { ToggleItem } from "./SettingsStyles.jsx";
import { InventoryViewport } from "./InventoryStyles.jsx";

const Frame = styled(InventoryViewport)`
  isolation: isolate;
  &:fullscreen {
    width: 100vw;
    height: 100vh;
    border: 0;
    border-radius: 0;
  }
`;
const Picture = styled.div`
  position: absolute;
  inset: 0;
`;

/**
 * A 3D picture of a page that can fill the screen. Then its settings are where those of the game are: in
 * the drawer behind the gear in the upper right corner (SettingsDrawer.jsx). On the page they are in its
 * own panel, so there is no gear. `screen`: of `useFullScreen(frame)`; `picture`: the ref that the
 * scene is drawn into; `picture_key`: a new one gives it a fresh element; `over`: what lies on the
 * picture, such as a game controller; `children`: the settings.
 */
export default function FullScreenDisplay({
  frame,
  screen,
  picture,
  picture_key,
  style,
  over,
  children,
}) {
  const { full } = screen,
    [open, set_open] = useState(false),
    [bounds, set_bounds] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) =>
      set_bounds({ width: contentRect.width, height: contentRect.height }),
    );
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, [frame]);
  return (
    <Frame ref={frame} style={style}>
      <Picture ref={picture} key={picture_key} />
      {over}
      {full && (
        <SettingsDrawer bounds={bounds} open={open} on_open={set_open}>
          {children}
        </SettingsDrawer>
      )}
    </Frame>
  );
}

/** The switch to full screen, as in the settings of the game. */
export function FullScreenSwitch({ screen }) {
  const { full, supported, failed, toggle } = screen;
  return (
    <>
      <ToggleItem>
        {AppText.get(KEY_GAMES_PLAY_FULL_SCREEN_LABEL)}
        <Switch
          checked={full}
          disabled={!supported && !full}
          onChange={toggle}
        />
      </ToggleItem>
      {(!supported || failed) && (
        <p role="status">
          {AppText.get(
            failed
              ? KEY_GAMES_PLAY_FULL_SCREEN_ERROR
              : KEY_GAMES_PLAY_FULL_SCREEN_UNAVAILABLE,
          )}
        </p>
      )}
    </>
  );
}
