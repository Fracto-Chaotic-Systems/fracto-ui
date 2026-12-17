export const TELEMETRY_RECORDING_TEXT = {
  viewerLimit:
    "At most three connected viewers can inspect telemetry. Close another telemetry view or resume live viewing.",
  arming:
    "Arming capture; waiting for local producers. Work already in progress may have missing beginnings.",
  memory:
    "Memory-only history: only the most recent minute is available; capture runs only while a telemetry viewer is connected. Restart or eviction loses history.",
  durable:
    "Durable recording: retained events survive server restarts, subject to storage limits.",
  unknown: "History retention mode was not reported by this server.",
  interrupted:
    "Live observation interrupted; retained history may be incomplete or unavailable.",
  arrivals:
    "Newest retained arrivals first. Each page scans at most 512 records and returns 50 matches. Empty filtered pages can have older matches; use Scan older records. This is not a full time-window search.",
};
