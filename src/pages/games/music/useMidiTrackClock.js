import { useEffect, useMemo, useState } from "react";
import { start_track_clock } from "./MidiTrackPlayback.js";

// The playhead follows the player while playing, holds its place while paused
// or buffering, sits at the end when completed and at the start otherwise.
export const HELD_STATUSES = new Set(["paused", "buffering"]);

export function track_clock_position(status, frame, playback_id, duration) {
  if (status === "completed") return { position: duration, running: false };
  const current =
    (status === "playing" || HELD_STATUSES.has(status)) &&
    frame?.playback_id === playback_id;
  return {
    position: current ? frame.position_seconds : 0,
    running: !!(current && status === "playing" && frame.clock_started),
  };
}

export default function useMidiTrackClock(status, playback_id, read, duration) {
  const [frame, set_frame] = useState(null);
  const held_frame = useMemo(() => {
    if (!HELD_STATUSES.has(status)) return null;
    const snapshot = read();
    return snapshot?.playback_id === playback_id ? snapshot : null;
  }, [status, playback_id, read]);
  useEffect(() => {
    if (status !== "playing") return;
    return start_track_clock(read, set_frame);
  }, [status, playback_id, read]);
  return track_clock_position(
    status,
    HELD_STATUSES.has(status) ? held_frame : frame,
    playback_id,
    duration,
  );
}
