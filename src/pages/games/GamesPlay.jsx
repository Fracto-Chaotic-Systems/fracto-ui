import { useEffect, useRef, useState, useReducer, useCallback } from "react";
import styled from "styled-components";
import { MainStyles as styles } from "../../styles/MainStyles.jsx";
import AppText from "../../AppText.jsx";
import SettingsDrawer from "./SettingsDrawer.jsx";
import GamesPlaySettings from "./GamesPlaySettings.jsx";
import GamesPlayInteractive from "./GamesPlayInteractive.jsx";
import GamesPlayPrelude from "./GamesPlayPrelude.jsx";
import GamesPlayConfirmation from "./GamesPlayConfirmation.jsx";
import GamesPlayIntroTitle from "./GamesPlayIntroTitle.jsx";
import GamesPlayTv from "./GamesPlayTv.jsx";
import { INITIAL_PLAY_FLOW, play_flow_reducer } from "./GamesPlayFlow.js";
import { create_prelude_soundtrack } from "./GamesPlayPreludeAudio.js";
import GamesPlayGrass from "./GamesPlayGrass.jsx";
import useCrtMediaFeed from "./useCrtMediaFeed.js";
import { KEY_GAMES_PLAY_TITLE } from "../../text/GamesText.jsx";

const PlayPanel = styled.div`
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

const PlayContent = styled.div`
  position: relative;
  isolation: isolate;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  background-color: ${({ $waiting }) => ($waiting ? "#ffffff" : "#554e36")};

  &:fullscreen {
    width: 100vw;
    height: 100vh;
    max-width: none;
    max-height: none;
    margin: 0;
    flex: none;
  }
`;

export default function GamesPlay({
  crt_content,
  flight_plan,
  auto_pilot_tuning,
} = {}) {
  const [flow, dispatch_flow] = useReducer(
    play_flow_reducer,
    INITIAL_PLAY_FLOW,
  );
  const [settings_open, set_settings_open] = useState(false);
  // The TV plays the media catalog's "tv screens" folder unless a context
  // supplies its own content.
  const feed_content = useCrtMediaFeed();
  const content_ref = useRef(null);
  const gear_ref = useRef(null);
  const audio_ref = useRef(null);
  const soundtrack = useRef(null);
  const [audio_error, set_audio_error] = useState(false);
  useEffect(() => {
    const player = create_prelude_soundtrack(audio_ref.current, () =>
      set_audio_error(true),
    );
    soundtrack.current = player;
    return () => {
      player.dispose();
      soundtrack.current = null;
    };
  }, []);
  const reset_game = () => {
    set_settings_open(false);
    set_audio_error(false);
    soundtrack.current?.start(flow.run + 1);
    dispatch_flow({ type: "reset" });
  };
  const [content_bounds, set_content_bounds] = useState({
    width: 0,
    height: 0,
  });
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      set_content_bounds({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });
    observer.observe(content_ref.current);
    return () => observer.disconnect();
  }, []);
  const complete_prelude = useCallback(() => {
    dispatch_flow({ type: "prelude_complete", run: flow.run });
  }, [flow.run]);
  useEffect(() => {
    if (flow.phase === "interactive" && flow.run > 0) gear_ref.current?.focus();
  }, [flow.phase, flow.run]);
  const skip_prelude = () =>
    dispatch_flow({ type: "skip_prelude", run: flow.run });
  const confirm_play = () => {
    soundtrack.current?.stop(flow.run);
    dispatch_flow({ type: "confirm", run: flow.run });
  };
  const reveal_prelude_tv = useCallback(() => {
    dispatch_flow({ type: "prelude_tv_reveal", run: flow.run });
  }, [flow.run]);
  const prepare_background = useCallback(() => {
    dispatch_flow({ type: "prelude_background_prepare", run: flow.run });
  }, [flow.run]);

  return (
    <PlayPanel>
      <audio
        ref={audio_ref}
        src="/audio/twelve-note-fugue.mp3"
        preload="auto"
        aria-hidden="true"
        data-prelude-soundtrack="true"
      />
      <styles.SectionTitle>
        {AppText.get(KEY_GAMES_PLAY_TITLE)}
      </styles.SectionTitle>
      <PlayContent
        ref={content_ref}
        $waiting={flow.phase !== "interactive"}
        onClickCapture={(event) => {
          if (flow.phase !== "prelude") return;
          event.preventDefault();
          event.stopPropagation();
          if (audio_error) reset_game();
          else skip_prelude();
        }}
        onKeyDownCapture={(event) => {
          if (
            flow.phase !== "prelude" ||
            !["Enter", " ", "Escape"].includes(event.key)
          )
            return;
          event.preventDefault();
          event.stopPropagation();
          if (audio_error) reset_game();
          else skip_prelude();
        }}
      >
        {(flow.phase !== "prelude" || flow.background_prepared) && (
          <GamesPlayGrass
            key={`grass-${flow.run}`}
            introduction={flow.run > 0}
            reveal_limit={4}
            audio_ref={audio_ref}
            width_px={content_bounds.width}
            height_px={content_bounds.height}
          />
        )}
        {flow.phase === "prelude" && (
          <GamesPlayPrelude
            key={`prelude-${flow.run}`}
            on_complete={complete_prelude}
            on_tv_reveal={reveal_prelude_tv}
            on_prepare={prepare_background}
            audio_ref={audio_ref}
            audio_error={audio_error}
          />
        )}
        {flow.phase === "confirmation" && (
          <GamesPlayConfirmation
            key={`confirmation-${flow.run}`}
            on_confirm={confirm_play}
          />
        )}
        {flow.phase === "confirmation" && (
          <GamesPlayIntroTitle
            key={`intro-title-${flow.run}`}
            audio_ref={audio_ref}
            width_px={content_bounds.width}
          />
        )}
        {flow.phase === "interactive" && (
          <GamesPlayInteractive
            flight_plan={flight_plan}
            auto_pilot_tuning={auto_pilot_tuning}
            key={`interactive-${flow.run}`}
            width_px={content_bounds.width}
            height_px={content_bounds.height}
          />
        )}
        <GamesPlayTv
          key="tv"
          crt_content={crt_content ?? feed_content}
          visible={flow.tv_visible}
          prelude={flow.phase !== "interactive"}
        />
        <SettingsDrawer
          bounds={content_bounds}
          open={settings_open}
          on_open={set_settings_open}
          gear={flow.phase === "interactive"}
          gear_ref={gear_ref}
        >
          <GamesPlaySettings
            fullscreen_target_ref={content_ref}
            on_reset={reset_game}
          />
        </SettingsDrawer>
      </PlayContent>
    </PlayPanel>
  );
}
