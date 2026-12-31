import { useId, useRef, useState } from "react";
import styled from "styled-components";
import Drawer from "@mui/material/Drawer";
import ClickAwayListener from "@mui/material/ClickAwayListener";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faGear, faXmark } from "@fortawesome/free-solid-svg-icons";
import AppText from "../../AppText.jsx";
import AppSettings from "../../AppSettings.jsx";
import CoolSplitter, {
  SPLITTER_LAYOUT_FLOW,
  SPLITTER_TYPE_VERTICAL,
} from "../../utils/ui/CoolSplitter.jsx";
import { SPLITTER_WIDTH_PX } from "../../constants.jsx";
import { KEY_GAMES_PLAY_SETTINGS_POSITION } from "../../settings/GamesSettings.jsx";
import {
  MAX_SETTINGS_POSITION,
  MIN_SETTINGS_POSITION,
  settings_drawer_layout,
} from "./GamesPlaySettingsLayout.js";
import {
  KEY_GAMES_PLAY_SETTINGS,
  KEY_GAMES_PLAY_SETTINGS_TITLE,
  KEY_GAMES_PLAY_SETTINGS_CLOSE,
} from "../../text/GamesText.jsx";

const SettingsIcon = styled.button`
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  padding: 0;
  border: 0;
  border-radius: 0.25rem;
  background: transparent;
  color: #666666;
  font-size: 1.25rem;

  &:hover,
  &:focus-visible {
    background: #eeeeee;
    color: #444444;
  }
`;

const SettingsToggle = styled(SettingsIcon)`
  z-index: 1;
  color: #444444;

  &:hover,
  &:focus-visible {
    background: #00000010;
    color: #222222;
  }

  /* Closed: the gear sits over the scene, so it is white, drawn as an outline
     that fills in on hover or focus. Font Awesome Free has no outlined gear, so
     the solid gear's path is stroked instead of filled. Open: the close icon
     sits over the light drawer and keeps the dark colors above. */
  &[aria-expanded="false"] {
    color: #ffffff;

    svg {
      overflow: visible;
    }

    path {
      fill: transparent;
      stroke: currentColor;
      stroke-width: 40;
      stroke-linejoin: round;
      transition: fill 120ms ease;
    }

    &:hover,
    &:focus-visible {
      background: #ffffff26;
      color: #ffffff;

      path {
        fill: currentColor;
      }
    }
  }
`;

const SettingsContent = styled.div`
  position: relative;
  box-sizing: border-box;
  flex: 1;
  min-width: 0;
  height: 100%;
  overflow: auto;
  padding: 0.5rem;
  color: #444444;
`;

const SettingsHeading = styled.h2`
  margin: 0;
  padding-right: 2rem;
`;

/**
 * The settings of a picture that fills its area: a gear in the upper right corner, and the drawer it opens
 * from the right, with `children` in it. Put it last into a positioned element of `bounds` ({ width,
 * height } in pixels). Who uses it keeps whether it is `open`; `gear`: whether the gear is there.
 * Its width is the same wherever it is used, and remembered.
 */
export default function SettingsDrawer({
  bounds,
  open,
  on_open,
  gear = true,
  gear_ref: given_ref,
  children,
}) {
  const own_ref = useRef(null),
    gear_ref = given_ref ?? own_ref;
  const [saved_position, set_saved_position] = useState(() =>
    AppSettings.get(KEY_GAMES_PLAY_SETTINGS_POSITION),
  );
  const layout = settings_drawer_layout(bounds.width, saved_position);
  const resize_settings = (position) => {
    if (!Number.isFinite(position)) return;
    const bounded = Math.min(
      MAX_SETTINGS_POSITION,
      Math.max(MIN_SETTINGS_POSITION, position),
    );
    set_saved_position(bounded);
    AppSettings.on_settings_changed({
      [KEY_GAMES_PLAY_SETTINGS_POSITION]: bounded,
    });
  };
  const drawer_id = useId();
  const heading_id = useId();
  const close_settings = () => {
    on_open(false);
    gear_ref.current?.focus();
  };
  return (
    <>
      {gear && (
        <SettingsToggle
          ref={gear_ref}
          type="button"
          title={AppText.get(
            open ? KEY_GAMES_PLAY_SETTINGS_CLOSE : KEY_GAMES_PLAY_SETTINGS,
          )}
          aria-label={AppText.get(
            open ? KEY_GAMES_PLAY_SETTINGS_CLOSE : KEY_GAMES_PLAY_SETTINGS,
          )}
          aria-expanded={open}
          aria-controls={open ? drawer_id : undefined}
          aria-haspopup="dialog"
          onClick={() => on_open(!open)}
        >
          <FontAwesomeIcon icon={open ? faXmark : faGear} />
        </SettingsToggle>
      )}
      <ClickAwayListener
        onClickAway={(event) => {
          if (open && !gear_ref.current?.contains(event.target)) {
            on_open(false);
          }
        }}
      >
        <Drawer
          variant="persistent"
          anchor="right"
          open={open}
          sx={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            zIndex: 0,
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              close_settings();
            }
          }}
          slotProps={{
            paper: {
              id: drawer_id,
              role: "dialog",
              "aria-labelledby": heading_id,
              style: {
                position: "absolute",
                width: layout.width,
                maxWidth: "100%",
                height: "100%",
                flexDirection: "row",
                overflow: "hidden",
                pointerEvents: "auto",
              },
            },
          }}
        >
          {open && bounds.width > 0 && (
            <CoolSplitter
              type={SPLITTER_TYPE_VERTICAL}
              layout={SPLITTER_LAYOUT_FLOW}
              name={KEY_GAMES_PLAY_SETTINGS_POSITION}
              bar_width_px={SPLITTER_WIDTH_PX}
              container_bounds={bounds}
              position={layout.position * bounds.width}
              min_position={MIN_SETTINGS_POSITION * bounds.width}
              max_position={MAX_SETTINGS_POSITION * bounds.width}
              on_change={(position) => resize_settings(position / bounds.width)}
            />
          )}
          <SettingsContent>
            <SettingsHeading id={heading_id}>
              {AppText.get(KEY_GAMES_PLAY_SETTINGS_TITLE)}
            </SettingsHeading>
            {children}
          </SettingsContent>
        </Drawer>
      </ClickAwayListener>
    </>
  );
}
