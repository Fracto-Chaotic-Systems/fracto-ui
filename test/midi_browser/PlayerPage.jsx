import { useRef } from "react";
import AppText from "../../src/AppText.jsx";
import { MUSIC_TEXT } from "../../src/text/GamesText.jsx";
import useMidiPlayer from "../../src/pages/games/music/useMidiPlayer.js";
import MidiPlayerPanel from "../../src/pages/games/music/MidiPlayerPanel.jsx";

const text = (key) => AppText.get(MUSIC_TEXT[key]);

/**
 * The harness's player page: a local file input, Play and Stop and the full
 * status line, around the product player (useMidiPlayer + MidiPlayerPanel).
 * The checks drive these controls by their labels ("Play", "Stop").
 */
export default function PlayerPage() {
  const input = useRef(null);
  const player = useMidiPlayer();
  const { snapshot, loaded, reading } = player;
  const busy =
    reading || ["loading", "playing", "buffering"].includes(snapshot.status);
  return (
    <section>
      <input
        ref={input}
        type="file"
        accept=".mid,.midi,audio/midi,audio/x-midi"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void player.open_file(file);
        }}
      />
      <p role="status" aria-live="polite">
        {text(reading ? "reading" : snapshot.status) || text("idle")}
        {snapshot.loading_progress &&
          ` ${text("loading_progress").replace("{completed}", snapshot.loading_progress.completed).replace("{total}", snapshot.loading_progress.total)}`}
      </p>
      <div>
        <button onClick={() => input.current?.click()}>Open MIDI</button>
        <button
          disabled={
            !loaded ||
            busy ||
            (player.catalog.status === "loading" && !player.catalog.catalog)
          }
          onClick={player.play}
        >
          Play
        </button>
        <button disabled={!busy} onClick={player.stop}>
          Stop
        </button>
        <span>{player.file_name}</span>
      </div>
      <MidiPlayerPanel player={player} />
    </section>
  );
}
