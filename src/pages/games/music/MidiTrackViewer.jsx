import { memo, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import AppText from "../../../AppText.jsx";
import { MUSIC_TEXT } from "../../../text/GamesText.jsx";
import { build_midi_display_model } from "./MidiDisplayModel.js";
import { index_track_notes, MAX_TRACK_ZOOM } from "./MidiTrackGeometry.js";
import {
  build_track_event_lanes,
  arrange_track_rows,
  follow_track_scroll,
} from "./MidiTrackPlayback.js";
import useTrackViewport from "./useTrackViewport.js";
import useMidiTrackClock from "./useMidiTrackClock.js";
import MidiTrackBody from "./MidiTrackBody.jsx";
import { MusicButton } from "./MusicStyles.jsx";
import {
  TrackSection,
  TrackToolbar,
  TrackPanelControls,
} from "./MidiTrackStyles.jsx";

const text = (key, values = {}) => {
  let value = AppText.get(MUSIC_TEXT[key]);
  for (const [name, replacement] of Object.entries(values))
    value = value.replaceAll(`{${name}}`, String(replacement));
  return value;
};
function MidiTrackViewer({
  song,
  status,
  playback_id,
  get_snapshot,
  mix,
  set_mix,
  reset_mix,
  instruments,
  set_instrument,
  catalog,
  // Optional element (the MIDI page's right panel) that hosts the zoom, fit,
  // reset mix and follow controls; without it they sit above the tracks.
  controls_host = null,
  // The MIDI page lists conductor/empty tracks on its metadata tab instead.
  show_conductor_tracks = true,
  // Fill the container's height (MIDI page) instead of the 26rem cap.
  fill = false,
}) {
  const model = useMemo(() => build_midi_display_model(song), [song]);
  const rows = useMemo(
    () =>
      arrange_track_rows(
        model.rows.flatMap((track) =>
          track.routes.map((route) => ({
            ...route,
            kind: "notes",
            name: track.name || text("track_name", { number: track.index + 1 }),
            instrument_name: track.instrument_name,
            index: index_track_notes(route.notes),
          })),
        ),
        build_track_event_lanes(song),
      ),
    [model, song],
  );
  const [selected, set_selected] = useState(null);
  const [follow, set_follow] = useState(true);
  const {
    ref: viewport_ref,
    viewport,
    geometry,
    zoom,
    change_zoom,
    on_scroll,
    fit,
    scroll_to,
  } = useTrackViewport(song.duration_seconds);
  const { position, running } = useMidiTrackClock(
    status,
    playback_id,
    get_snapshot,
    song.duration_seconds,
  );
  useEffect(() => {
    if (!follow || !["playing", "completed", "stopped"].includes(status))
      return;
    const left = follow_track_scroll(
      position,
      geometry.scale,
      viewport.left,
      geometry.width,
      geometry.extent,
    );
    if (Math.abs(left - viewport.left) > 0.5) scroll_to(left);
  }, [
    follow,
    status,
    position,
    geometry.scale,
    geometry.width,
    geometry.extent,
    viewport.left,
    scroll_to,
  ]);
  const summary = (row) =>
    text("track_summary", {
      name: row.name,
      channel: row.channel + 1,
      count: row.note_count,
      min: row.pitch_range.min,
      max: row.pitch_range.max,
    });
  const Controls = controls_host ? TrackPanelControls : TrackToolbar;
  const controls = (
    <Controls>
      <label>
        {text("zoom")}
        <input
          type="range"
          aria-label={text("zoom")}
          min="0"
          max={MAX_TRACK_ZOOM}
          step="0.25"
          value={zoom}
          disabled={song.duration_seconds <= 0}
          onChange={(event) => change_zoom(Number(event.target.value))}
        />
      </label>
      <MusicButton onClick={fit}>{text("fit_tracks")}</MusicButton>
      <MusicButton onClick={reset_mix}>{text("reset_mix")}</MusicButton>
      <label>
        <input
          type="checkbox"
          checked={follow}
          onChange={(event) => set_follow(event.target.checked)}
        />
        {text("follow_playhead")}
      </label>
    </Controls>
  );
  return (
    <TrackSection $fill={fill} aria-label={text("tracks")}>
      {controls_host ? createPortal(controls, controls_host) : controls}
      <MidiTrackBody
        fill={fill}
        viewport_ref={viewport_ref}
        viewport={viewport}
        geometry={geometry}
        on_scroll={on_scroll}
        rows={rows}
        duration={song.duration_seconds}
        selected={selected}
        on_select={set_selected}
        summary={summary}
        position={position}
        running={running}
        mix={mix}
        catalog={catalog}
        instruments={instruments}
        set_instrument={set_instrument}
        set_mix={set_mix}
      />
      {show_conductor_tracks && model.conductor_tracks.length > 0 && (
        <details>
          <summary>
            {text("conductor_tracks", { count: model.conductor_tracks.length })}
          </summary>
          <ul>
            {model.conductor_tracks.map((track) => (
              <li key={track.id}>
                {track.name || text("track_name", { number: track.index + 1 })}
              </li>
            ))}
          </ul>
        </details>
      )}
    </TrackSection>
  );
}
export default memo(MidiTrackViewer);
