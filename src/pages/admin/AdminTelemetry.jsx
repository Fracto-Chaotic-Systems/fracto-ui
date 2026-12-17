import { TELEMETRY_RECORDING_TEXT as RecordingText } from "../../text/TelemetryText.js";
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { service_origin } from "../../utils/service_origin.jsx";
import { create_telemetry_backend } from "../../backend/TelemetryBackend.js";
import { watch_overview } from "./TelemetryLive.js";
import {
  metrics_for,
  object_id,
  trace_id,
  freshness,
} from "./TelemetryModel.js";
import { TelemetryPanel } from "./TelemetryStyles.jsx";
import TelemetryTopology from "./TelemetryTopology.jsx";
import TelemetryTrace, { EventTable } from "./TelemetryTrace.jsx";

function OperationInspector({ client, selection, openTrace, reportError }) {
  const [mode, setMode] = useState("events"),
    [page, setPage] = useState({ events: [] });
  const [query, setQuery] = useState({ cursor: null, tick: 0 }),
    [busy, setBusy] = useState(false);
  const key = JSON.stringify({
    nodeId: selection?.nodeId,
    stages: selection?.stages,
    target: selection?.target,
  });
  useEffect(() => {
    const abort = new AbortController();
    let stopped = false;
    const parameters = new URLSearchParams();
    const filter = JSON.parse(key);
    if (filter.nodeId) parameters.set("nodeId", filter.nodeId);
    if (filter.stages?.length)
      parameters.set("stages", filter.stages.join(","));
    if (filter.target) parameters.set("target", filter.target);
    if (query.cursor) parameters.set("cursor", query.cursor);
    if (mode === "errors") parameters.set("errorsOnly", "true");
    client
      .get(`activities?${parameters}`, abort.signal)
      .then((result) => {
        if (!stopped) {
          setPage(result);
          setBusy(false);
        }
      })
      .catch((e) => {
        if (!stopped) {
          reportError(e);
          setBusy(false);
        }
      });
    return () => {
      stopped = true;
      abort.abort();
    };
  }, [client, key, mode, query, reportError]);
  const reload = (cursor) => {
    setBusy(true);
    setQuery((old) => ({ cursor, tick: old.tick + 1 }));
  };
  return (
    <section
      className="telemetry-inspector"
      aria-label="Recent correlated events"
    >
      <h3>{selection?.label || "All entities"} · retained events</h3>
      <div className="telemetry-toolbar">
        <button
          aria-pressed={mode === "events"}
          onClick={() => {
            setMode("events");
            reload(null);
          }}
        >
          Events
        </button>
        <button
          aria-pressed={mode === "errors"}
          onClick={() => {
            setMode("errors");
            reload(null);
          }}
        >
          Errors
        </button>
        <button disabled={busy} onClick={() => reload(null)}>
          Refresh latest
        </button>
        <button disabled={!page.next || busy} onClick={() => reload(page.next)}>
          Scan older records
        </button>
      </div>
      <p className="telemetry-note">{RecordingText.arrivals}</p>
      {!page.events.length ? (
        <p>No matching records in this scanned page.</p>
      ) : (
        <EventTable events={page.events} openTrace={openTrace} />
      )}
    </section>
  );
}

export default function AdminTelemetry({ active = false, local = true }) {
  const panel = useRef(null),
    inspection = useRef(null);
  const [paused, setPaused] = useState(false),
    [visible, setVisible] = useState(!document.hidden);
  const [view, setView] = useState({
    topology: null,
    snapshot: { latest: [] },
  });
  const [status, setStatus] = useState("Not connected"),
    [warning, setWarning] = useState("");
  const [selection, setSelection] = useState(null),
    [lookup, setLookup] = useState("");
  useEffect(() => {
    if (selection) inspection.current?.scrollIntoView({ block: "start" });
  }, [selection]);
  const [trace, setTrace] = useState(() => {
    const id = new URLSearchParams(window.location.search).get(
      "telemetryTrace",
    );
    return trace_id(id) ? { id } : null;
  });
  const [now, setNow] = useState(() => Date.now());
  const client = useMemo(
    () => create_telemetry_backend(service_origin("main")),
    [],
  );
  const enabled = local && active && visible && !paused;
  const overviewEnabled = enabled && !trace;
  useEffect(() => {
    client.setVisible(enabled);
    return () => client.setVisible(false);
  }, [client, enabled]);
  const reportError = useCallback((error) => {
    if (error.status === 403 || error.status === 401) {
      setPaused(true);
      setWarning("Access denied; sign in with administrator access.");
    } else
      setWarning(
        error.status === 429 ? RecordingText.viewerLimit : error.message,
      );
  }, []);
  const select = useCallback(
    (data) =>
      setSelection({
        label: data.label,
        nodeId: data.nodeId,
        stages: data.stages,
        target: data.target,
      }),
    [],
  );
  const openTrace = useCallback((id, errorId) => {
    if (!trace_id(id)) return;
    setTrace({ id, errorId });
    const url = new URL(window.location.href);
    url.searchParams.set("telemetryTrace", id);
    window.history.replaceState(null, "", url);
  }, []);
  const closeTrace = () => {
    setTrace(null);
    setPaused(false);
    const url = new URL(window.location.href);
    url.searchParams.delete("telemetryTrace");
    window.history.replaceState(null, "", url);
    panel.current?.scrollIntoView({ block: "start" });
  };
  useEffect(() => {
    const change = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", change);
    return () => document.removeEventListener("visibilitychange", change);
  }, []);
  useEffect(() => {
    if (!overviewEnabled) return;
    const timer = setInterval(() => setNow(Date.now()), 2000);
    const stop = watch_overview(client, {
      update: (value) => {
        setView(value);
        setNow(Date.now());
      },
      status: (value) => {
        setStatus(value);
        if (value === "Access denied") setPaused(true);
      },
      gap: setWarning,
    });
    return () => {
      clearInterval(timer);
      stop();
    };
  }, [client, overviewEnabled]);
  const resolve = async (e) => {
    e.preventDefault();
    const id = lookup.trim();
    if (trace_id(id)) return openTrace(id);
    if (!object_id(id))
      return setWarning("Enter a trace ID or an action/error UUID.");
    try {
      try {
        const error = await client.get(`errors/${id}`);
        return openTrace(error.traceId, error.errorId);
      } catch (error) {
        if (error.status !== 404) throw error;
      }
      const action = await client.get(`actions/${id}`);
      if (action.traceIds.length) openTrace(action.traceIds[0]);
      else setWarning("No retained trace found for this action.");
    } catch (error) {
      reportError(error);
    }
  };
  if (!local)
    return (
      <p>
        Telemetry describes one installation. Open this server's own UI to
        inspect its local topology.
      </p>
    );
  const latest = view.snapshot.latest,
    metric = selection && metrics_for(selection, latest, now);
  const selectedHealth =
    selection &&
    latest.find((e) => e.type === "health" && e.nodeId === selection.nodeId);
  return (
    <TelemetryPanel ref={panel}>
      <h3>Server telemetry</h3>
      <div className="telemetry-status" role="status">
        {!active || !visible
          ? "Inactive · subscriptions closed"
          : paused
            ? "Paused · observation gap on resume"
            : trace
              ? "Inspecting trace · overview paused"
              : status}
        {view.topology && (
          <>
            {" "}
            · <strong>{view.topology.deploymentId}</strong>
          </>
        )}
      </div>
      <p className="telemetry-note">
        {RecordingText[view.snapshot.recording?.mode] || RecordingText.unknown}
      </p>
      <div className="telemetry-toolbar">
        <button onClick={() => setPaused((p) => !p)}>
          {paused ? "Resume live" : "Pause"}
        </button>
        <span>Displayed sample {new Date(now).toLocaleTimeString()}</span>
        {trace && <button onClick={closeTrace}>Return to live topology</button>}
      </div>
      {warning && (
        <div className="telemetry-warning" role="alert">
          {warning} <button onClick={() => setWarning("")}>Dismiss</button>
        </div>
      )}
      {latest.some((e) => e.droppedTotal > 0 || e.storageFailures > 0) && (
        <p className="telemetry-warning">
          Capture loss or storage failures reported. Some histories may be
          incomplete.
        </p>
      )}
      {view.topology ? (
        <>
          <div className="telemetry-toolbar">
            {view.topology.nodes.map((n) => {
              const health = latest.find(
                (e) => e.type === "health" && e.nodeId === n.id,
              );
              return (
                <button
                  key={n.id}
                  onClick={() =>
                    select({ label: n.serviceId, nodeId: n.id, stages: [] })
                  }
                >
                  {n.serviceId.replace("fracto-", "")} ·{" "}
                  {view.snapshot.availability?.[n.serviceId] ||
                    "availability unknown"}{" "}
                  · emitter {freshness(health, now)}
                </button>
              );
            })}
          </div>
          {active && visible && (
            <TelemetryTopology
              topology={view.topology}
              latest={latest}
              now={now}
              onSelect={select}
              animate={overviewEnabled}
            />
          )}
          {selection && (
            <aside ref={inspection} className="telemetry-inspector">
              <h3>{selection.label}</h3>
              <p>
                Latest reported interval: {metric.count ?? "unknown"} stage
                completions · {metric.inFlight ?? "unknown"} stages in flight ·{" "}
                {metric.failed ?? "unknown"} failures · {metric.state}.
              </p>
              <p className="telemetry-note">
                Stage counts are not unique tiles or meshes. No measured
                occupancy/capacity is implied. Opaque endpoints show local
                observations only.
              </p>
              {selectedHealth && (
                <p>
                  Local observing process: CPU{" "}
                  {selectedHealth.cpuPercent?.toFixed(1) ?? "unknown"}% of one
                  core · RSS{" "}
                  {Number.isFinite(selectedHealth.rssBytes)
                    ? `${(selectedHealth.rssBytes / 1048576).toFixed(1)} MiB`
                    : "unknown"}{" "}
                  · emitter {freshness(selectedHealth, now)} · drops{" "}
                  {selectedHealth.droppedTotal ?? "unknown"} · storage failures{" "}
                  {selectedHealth.storageFailures ?? "unknown"}.
                </p>
              )}
              <button onClick={() => setSelection(null)}>All entities</button>
            </aside>
          )}
          {active && visible && (
            <OperationInspector
              key={JSON.stringify(selection)}
              client={client}
              selection={selection}
              openTrace={openTrace}
              reportError={reportError}
            />
          )}
        </>
      ) : (
        <p>
          {trace
            ? "Overview paused while inspecting a trace. Return to live topology to load current samples."
            : "Waiting for authorized local telemetry. No sample is shown as zero activity."}
        </p>
      )}
      <form onSubmit={resolve} className="telemetry-toolbar">
        <label>
          Trace / action / error ID{" "}
          <input
            type="text"
            value={lookup}
            maxLength={96}
            onChange={(e) => setLookup(e.target.value)}
          />
        </label>
        <button disabled={!active || !visible}>Find retained trace</button>
      </form>
      {trace && active && visible && (
        <TelemetryTrace
          key={`${trace.id}:${trace.errorId || ""}`}
          client={client}
          traceId={trace.id}
          errorId={trace.errorId}
          openTrace={openTrace}
          reportError={reportError}
          live={enabled}
        />
      )}
    </TelemetryPanel>
  );
}
