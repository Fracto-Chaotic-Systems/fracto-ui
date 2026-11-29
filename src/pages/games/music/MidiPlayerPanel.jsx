import AppText from "../../../AppText.jsx";
import { MUSIC_TEXT } from "../../../text/GamesText.jsx";
import MidiTrackViewer from "./MidiTrackViewer.jsx";
import { MusicError } from "./MusicStyles.jsx";

const text = (key) => AppText.get(MUSIC_TEXT[key]);

/**
 * The MIDI player's status, errors and track viewer for a `useMidiPlayer`
 * instance, as shown on the MIDI catalog page. The page keeps the transport,
 * file name, embedded text and findings elsewhere (right panel and metadata
 * tab); the status line appears only while the listener is waiting (reading,
 * loading, buffering). `track_controls_host` receives the zoom, fit, reset mix
 * and follow controls; without it they sit above the tracks.
 */
export default function MidiPlayerPanel({
  player,
  track_controls_host = null,
}) {
  const { snapshot, reading, import_error } = player;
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
      {(reading || ["loading", "buffering"].includes(snapshot.status)) && (
        <p role="status" aria-live="polite">
          {text(reading ? "reading" : snapshot.status)}
          {snapshot.loading_progress &&
            ` ${text("loading_progress").replace("{completed}", snapshot.loading_progress.completed).replace("{total}", snapshot.loading_progress.total)}`}
        </p>
      )}
      {error_code && <MusicError role="alert">{text(error_code)}</MusicError>}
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
        />
      )}
    </>
  );
}
