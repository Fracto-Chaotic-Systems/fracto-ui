/** "m:ss", whole seconds rounded down. */
export const transport_clock = (seconds) => {
  const total = Math.floor(seconds || 0);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

/**
 * The MIDI page's transport from a `useMidiPlayer` state: which of Play,
 * Pause and Restart are enabled, Play's label key (`midi_resume` while
 * paused) and the "time / length" text (null until a file is loaded).
 * Play and Restart wait for the file and the instrument catalog; Pause is
 * available only while playing or buffering.
 */
export function transport_controls({ snapshot, loaded, reading, catalog }) {
  const status = snapshot?.status;
  const playing = status === "playing" || status === "buffering";
  const starting = Boolean(reading) || status === "loading";
  const catalog_pending = catalog?.status === "loading" && !catalog.catalog;
  return {
    play: {
      label: status === "paused" ? "midi_resume" : "midi_play",
      disabled: !loaded || playing || starting || catalog_pending,
    },
    pause: { disabled: !playing },
    restart: { disabled: !loaded || starting || catalog_pending },
    time: loaded
      ? `${transport_clock(snapshot.position_seconds)} / ${transport_clock(snapshot.duration_seconds)}`
      : null,
  };
}
