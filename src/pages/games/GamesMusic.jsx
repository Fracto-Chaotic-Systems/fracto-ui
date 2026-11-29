import { useRef } from "react";
import { MainStyles as styles } from "../../styles/MainStyles.jsx";
import AppText from "../../AppText.jsx";
import { KEY_GAMES_MUSIC_TITLE, MUSIC_TEXT } from "../../text/GamesText.jsx";
import useMidiPlayer from "./music/useMidiPlayer.js";
import MidiPlayerPanel from "./music/MidiPlayerPanel.jsx";
import { MusicPanel, MusicButton } from "./music/MusicStyles.jsx";

const text = (key) => AppText.get(MUSIC_TEXT[key]);

export default function GamesMusic() {
  const input = useRef(null);
  const player = useMidiPlayer();
  return (
    <>
      <styles.SectionTitle>
        {AppText.get(KEY_GAMES_MUSIC_TITLE)}
      </styles.SectionTitle>
      <MusicPanel aria-label={AppText.get(KEY_GAMES_MUSIC_TITLE)}>
        <input
          ref={input}
          type="file"
          accept=".mid,.midi,audio/midi,audio/x-midi"
          aria-label={text("file_input")}
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            void player.open_file(file);
          }}
        />
        <MidiPlayerPanel
          player={player}
          controls_before={
            <MusicButton onClick={() => input.current?.click()}>
              {text("open")}
            </MusicButton>
          }
        />
      </MusicPanel>
    </>
  );
}
