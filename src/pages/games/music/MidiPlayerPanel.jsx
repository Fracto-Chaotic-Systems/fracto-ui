import AppText from "../../../AppText.jsx";
import { MUSIC_TEXT } from "../../../text/GamesText.jsx";
import MidiTrackViewer from "./MidiTrackViewer.jsx";
import {
  MusicControls,
  MusicButton,
  MusicFilename,
  MusicMetadata,
  MusicError,
  MusicProgress,
} from "./MusicStyles.jsx";

const text = (key) => AppText.get(MUSIC_TEXT[key]);
const time = (seconds) => {
  const total = Math.floor(seconds || 0);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

/**
 * The MIDI player's controls, status, embedded text, progress, warnings and
 * track viewer for a `useMidiPlayer` instance. Shared by All Music (which adds
 * its Open MIDI button) and the MIDI catalog page (which opens catalog records).
 */
// `show_warnings: false` and `show_text: false` leave the player's findings and
// the file's embedded text to the caller (the MIDI page shows both on its
// metadata tab).
export default function MidiPlayerPanel({
  player,
  controls_before = null,
  show_warnings = true,
  show_text = true,
  track_controls_host = null,
  // "all" shows every state (idle, ready, playing, stopped…); "progress" shows
  // only reading, loading and buffering, while the listener is waiting.
  status_line = "all",
  // The MIDI page shows the file name in its right panel instead.
  show_file_name = true,
  show_conductor_tracks = true,
  // The MIDI page has its own transport and time in the right panel.
  show_transport = true,
  show_progress = true,
  fill_tracks = false,
}) {
  const { snapshot, loaded, reading, file_name, import_error } = player;
  const busy =
    reading || ["loading", "playing", "buffering"].includes(snapshot.status);
  const error_code =
    import_error ||
    (snapshot.error &&
      (MUSIC_TEXT[snapshot.error.code]
        ? snapshot.error.code
        : "playback_failed"));
  return (
    <>
      {player.catalog.status === "error" && (
        <p>{text("catalog_unavailable")}</p>
      )}
      {(controls_before || show_transport || show_file_name) && (
        <MusicControls>
          {controls_before}
          {show_transport && (
            <>
              <MusicButton
                disabled={
                  !loaded ||
                  busy ||
                  (player.catalog.status === "loading" &&
                    !player.catalog.catalog)
                }
                onClick={player.play}
              >
                {text("play")}
              </MusicButton>
              <MusicButton disabled={!busy} onClick={player.stop}>
                {text("stop")}
              </MusicButton>
            </>
          )}
          {show_file_name && (
            <MusicFilename>{file_name || text("no_file")}</MusicFilename>
          )}
        </MusicControls>
      )}
      {show_text &&
        player.song?.text_events.some((event) => event.text.trim()) && (
          <MusicMetadata aria-label={text("embedded_information")}>
            {player.song.text_events
              .filter((event) => event.text.trim())
              .map((event, index) => (
                <span key={event.id}>
                  {index > 0 && " · "}
                  {index === 0 ? (
                    <strong>{event.text.trim()}</strong>
                  ) : (
                    <em>{event.text.trim()}</em>
                  )}
                </span>
              ))}
          </MusicMetadata>
        )}
      {(status_line === "all" ||
        reading ||
        ["loading", "buffering"].includes(snapshot.status)) && (
        <p role="status" aria-live="polite">
          {text(reading ? "reading" : snapshot.status) || text("idle")}
          {snapshot.loading_progress &&
            ` ${text("loading_progress").replace("{completed}", snapshot.loading_progress.completed).replace("{total}", snapshot.loading_progress.total)}`}
        </p>
      )}
      {show_progress && loaded && (
        <MusicProgress aria-label={text("progress")}>
          {time(snapshot.position_seconds)} / {time(snapshot.duration_seconds)}
        </MusicProgress>
      )}
      {error_code && <MusicError role="alert">{text(error_code)}</MusicError>}
      {show_warnings && snapshot.warnings.length > 0 && (
        <ul>
          {snapshot.warnings.map((warning) => (
            <li key={warning.code}>
              {text(warning.code).replace("{count}", String(warning.count))}
            </li>
          ))}
        </ul>
      )}
      {player.song && (
        <MidiTrackViewer
          key={player.song_revision}
          song={player.song}
          status={snapshot.status}
          playback_id={snapshot.playback_id}
          get_snapshot={player.get_snapshot}
          mix={player.mix}
          set_mix={player.set_mix}
          reset_mix={player.reset_mix}
          catalog={player.catalog}
          instruments={player.instruments}
          set_instrument={player.set_instrument}
          controls_host={track_controls_host}
          show_conductor_tracks={show_conductor_tracks}
          fill={fill_tracks}
        />
      )}
    </>
  );
}
