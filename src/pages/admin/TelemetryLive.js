import { TELEMETRY_RECORDING_TEXT as RecordingText } from "../../text/TelemetryText.js";
import { LIMITS, merge_latest } from "./TelemetryModel.js";

// One connection per visible panel. Overview reductions publish at most 4 Hz.
export function watch_overview(client, { update, status, gap }) {
  let closed = false,
    socket,
    retry,
    publish,
    poll,
    abort,
    delay = 1000;
  let topology,
    snapshot = { latest: [] },
    assembly,
    dirty = false;
  const flush = () => {
    publish = null;
    if (!closed && dirty) {
      dirty = false;
      update({ topology, snapshot });
    }
  };
  const schedule = () => {
    dirty = true;
    publish ||= setTimeout(flush, 250);
  };
  const fail = (error) => {
    if (closed || error.name === "AbortError") return;
    status(
      error.status === 401 || error.status === 403
        ? "Access denied"
        : error.status === 404
          ? "Telemetry disabled or endpoint unavailable"
          : error.status === 429
            ? RecordingText.viewerLimit
            : "Reconnecting · observation gap",
    );
    gap(RecordingText.interrupted);
  };
  const fallback = async () => {
    abort?.abort();
    abort = new AbortController();
    try {
      const [t, s] = await Promise.all([
        client.get("topology", abort.signal),
        client.get("snapshot", abort.signal),
      ]);
      if (closed) return;
      topology = t;
      snapshot = s;
      schedule();
      status("Polling · degraded live view");
      poll = setTimeout(fallback, 5000);
    } catch (e) {
      if (!closed && e.name !== "AbortError") {
        fail(e);
        if (![401, 403, 404].includes(e.status))
          retry = setTimeout(connect, 10000);
      }
    }
  };
  const connect = () => {
    if (closed) return;
    status("Connecting");
    assembly = null;
    let disconnected = false;
    try {
      socket = client.socket();
    } catch {
      void fallback();
      return;
    }
    socket.onmessage = ({ data }) => {
      try {
        if (typeof data !== "string" || data.length > LIMITS.bytes)
          throw Error("frame bound");
        const frame = JSON.parse(data);
        if (frame.type === "topology") {
          if (
            topology &&
            topology.deploymentId !== frame.topology.deploymentId
          ) {
            snapshot = { latest: [] };
            gap("Telemetry source changed; current samples reset.");
          }
          topology = frame.topology;
        } else if (frame.type === "snapshot") {
          if (!assembly || frame.part === 0)
            assembly = { ...frame, latest: [] };
          if (
            assembly.epoch !== frame.epoch ||
            assembly.cursor !== frame.cursor
          )
            throw Error("snapshot cutover");
          assembly.latest = merge_latest(assembly.latest, frame.latest);
          if (frame.final) {
            if (snapshot.epoch && snapshot.epoch !== frame.epoch)
              gap("Collector restarted; live history reset.");
            snapshot = assembly;
            assembly = null;
            delay = 1000;
            const o = snapshot.observation;
            status(
              !o || (o.active && o.ready?.length >= o.producers?.length)
                ? "Live"
                : RecordingText.arming,
            );
            schedule();
          }
        } else if (frame.type === "observation") {
          snapshot = { ...snapshot, observation: frame.observation };
          const o = frame.observation;
          status(
            o.active && o.ready?.length >= o.producers?.length
              ? "Live"
              : RecordingText.arming,
          );
          schedule();
        } else if (frame.type === "events") {
          if (frame.events.length > 500) throw Error("event bound");
          if (frame.events.some((e) => e.type === "gap"))
            gap("Capture gap reported; inspect trace completeness.");
          snapshot = {
            ...snapshot,
            latest: merge_latest(snapshot.latest, frame.events),
          };
          schedule();
        }
      } catch {
        gap("Live buffer reset; resynchronizing.");
        socket.close();
      }
    };
    socket.onclose = () => {
      if (closed || disconnected) return;
      disconnected = true;
      fail({});
      // HTTP fallback supplies explicit access errors, which stop retrying.
      abort?.abort();
      abort = new AbortController();
      client
        .get("snapshot", abort.signal)
        .then((s) => {
          if (closed) return;
          snapshot = s;
          schedule();
          if (!topology) {
            void fallback();
            return;
          }
          retry = setTimeout(connect, delay + Math.random() * 500);
          delay = Math.min(30000, delay * 2);
        })
        .catch((e) => {
          if (!closed && e.name !== "AbortError") {
            fail(e);
            if (![401, 403, 404].includes(e.status))
              retry = setTimeout(connect, delay + Math.random() * 500);
          }
        });
    };
    socket.onerror = () => socket.close();
  };
  connect();
  return () => {
    closed = true;
    clearTimeout(retry);
    clearTimeout(publish);
    clearTimeout(poll);
    abort?.abort();
    socket?.close();
  };
}
