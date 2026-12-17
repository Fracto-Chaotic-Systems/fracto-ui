import { TELEMETRY_RECORDING_TEXT as RecordingText } from "../../text/TelemetryText.js";
import { useEffect, useState, useRef } from "react";
import { LIMITS, merge_events } from "./TelemetryModel.js";

function CapturedRecord({ event }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <details onToggle={(e) => setExpanded(e.currentTarget.open)}>
      <summary>Captured record</summary>
      {expanded && <pre>{JSON.stringify(event, null, 2)}</pre>}
    </details>
  );
}

export function EventTable({ events, openTrace, selectedError }) {
  return (
    <div className="telemetry-scroll">
      <table>
        <thead>
          <tr>
            <th>Captured time</th>
            <th>Service / stage</th>
            <th>Event</th>
            <th>Context</th>
          </tr>
        </thead>
        <tbody>
          {events.map((e) => (
            <tr
              key={e.id}
              className={e.type === "error" ? "telemetry-error" : ""}
            >
              <td>
                {new Date(e.timestamp).toISOString()}
                <br />
                {Number.isFinite(e.elapsedMs)
                  ? `${e.elapsedMs.toFixed(2)} ms in span`
                  : ""}
              </td>
              <td>
                {e.nodeId?.split("/").at(-1)}
                <br />
                <strong>{e.stageId}</strong>
              </td>
              <td>
                {e.phase || e.type}
                {e.code ? ` · ${e.code}` : ""}
                {e.status ? ` · HTTP ${e.status}` : ""}
                {selectedError && selectedError === e.errorId && (
                  <strong> · selected failure</strong>
                )}
                {e.type === "error" && (
                  <details>
                    <summary>Sanitized error context</summary>
                    <pre>
                      {JSON.stringify(
                        {
                          code: e.code,
                          category: e.category,
                          retryable: e.retryable,
                          diagnosticsOmitted: e.diagnosticsOmitted,
                          causeErrorId: e.causeErrorId,
                          frames: e.frames,
                        },
                        null,
                        2,
                      )}
                    </pre>
                  </details>
                )}
                <CapturedRecord event={e} />
              </td>
              <td>
                {openTrace && e.traceId && (
                  <button onClick={() => openTrace(e.traceId, e.errorId)}>
                    Open trace
                  </button>
                )}
                <br />
                <code>
                  span {e.spanId} · #{e.spanSequence}
                </code>
                <br />
                <code>parent {e.parentSpanId || "root"}</code>
                {e.linkedTraceId && (
                  <>
                    <br />
                    <button onClick={() => openTrace?.(e.linkedTraceId)}>
                      Linked trace
                    </button>
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function TelemetryTrace({
  client,
  traceId,
  errorId,
  openTrace,
  reportError,
  live = true,
}) {
  const [value, setValue] = useState({ events: [], status: "loading" });
  const panel = useRef(null);
  useEffect(() => {
    panel.current?.scrollIntoView({ block: "start" });
  }, []);
  const [next, setNext] = useState(null),
    [busy, setBusy] = useState(false),
    [request, setRequest] = useState({ after: 0, tick: 0 });
  const [action, setAction] = useState(null),
    [page, setPage] = useState(0);
  const [connection, setConnection] = useState(0);
  const [relationships, setRelationships] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    let stopped = false;
    const error =
      errorId && request.after === 0
        ? client.get(`errors/${errorId}`, abort.signal).catch((e) => {
            if (e.status === 404) return null;
            throw e;
          })
        : Promise.resolve(null);
    Promise.all([
      client.get(`traces/${traceId}?after=${request.after}`, abort.signal),
      error,
    ])
      .then(([result, failure]) => {
        if (stopped) return;
        setValue((previous) => ({
          ...result,
          errorRecord:
            request.after === 0
              ? failure?.traceId === traceId
                ? failure
                : null
              : previous.errorRecord,
          events: merge_events(
            result.status === "expired" ? [] : previous.events,
            [
              ...result.events,
              ...(failure?.traceId === traceId ? [failure] : []),
            ],
          ),
        }));
        setNext(result.next);
        setBusy(false);
        setPage(0);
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
  }, [client, traceId, request, reportError, errorId]);
  useEffect(() => {
    if (!live) return;
    let socket,
      stopped = false,
      disconnected = false,
      publish,
      retry,
      events = [],
      bytes = 0;
    try {
      socket = client.socket(traceId);
      socket.onmessage = ({ data }) => {
        try {
          if (data.length > LIMITS.bytes) throw Error("Trace frame limit");
          const frame = JSON.parse(data);
          if (frame.type === "snapshot" && frame.final) {
            setRequest((old) => ({ ...old, tick: old.tick + 1 })); // subscribe before HTTP catch-up
          }
          if (frame.type !== "events") return;
          bytes += data.length;
          if (
            bytes > LIMITS.bytes ||
            events.length + frame.events.length > LIMITS.trace
          )
            throw Error("Trace buffer limit; refresh retained records");
          events.push(...frame.events.filter((e) => e.traceId === traceId));
          publish ||= setTimeout(() => {
            const received = events;
            events = [];
            bytes = 0;
            publish = null;
            if (!stopped)
              setValue((old) => ({
                ...old,
                events: merge_events(old.events, received),
              }));
          }, 250);
        } catch (e) {
          reportError(e);
          socket.close();
        }
      };
      socket.onerror = () => socket.close();
      socket.onclose = () => {
        if (!stopped && !disconnected) {
          disconnected = true;
          reportError(
            Error(
              "Trace live stream interrupted; reconnecting with retained backfill.",
            ),
          );
          retry = setTimeout(
            () => setConnection((n) => n + 1),
            5000 + Math.random() * 1000,
          );
        }
      };
    } catch (e) {
      reportError(e);
    }
    return () => {
      stopped = true;
      clearTimeout(publish);
      clearTimeout(retry);
      socket?.close();
    };
  }, [client, traceId, reportError, connection, live]);
  const all = value.events;
  const origin =
    all.find((e) => e.root)?.actionId || all.find((e) => e.actionId)?.actionId;
  const lookupAction = async () => {
    try {
      setAction(await client.get(`actions/${origin}`));
    } catch (e) {
      reportError(e);
    }
  };
  const spans = [...new Map(all.map((e) => [e.spanId, e])).values()];
  const load = (after) => {
    setBusy(true);
    setRequest((old) => ({ after, tick: old.tick + 1 }));
  };
  return (
    <section
      ref={panel}
      className="telemetry-inspector"
      aria-label="Correlated trace"
    >
      <h3>Correlated trace</h3>
      <code>{traceId}</code>
      <p>
        Trace coverage: <strong>{value.status}</strong> ·{" "}
        {value.errorCount ?? "unknown"} recorded errors · {all.length} records
        loaded {next ? "· more retained records available" : ""}
      </p>
      <p className="telemetry-note">
        {RecordingText[value.recording?.mode] || RecordingText.unknown}
      </p>
      <p className="telemetry-note">
        Completeness describes captured local boundaries at the last query. Live
        arrivals do not recalculate completeness. Uncommitted process tails and
        remote internals may be unknown.
      </p>
      {value.status === "incomplete" && (
        <div className="telemetry-warning">
          Missing sequences: {value.missingSpans?.length || 0}; missing parents:{" "}
          {value.missingParents?.length || 0}; missing receivers:{" "}
          {value.missingReceivers?.length || 0}; interrupted:{" "}
          {String(value.interrupted)}; tombstone: {value.tombstone || "none"}.
        </div>
      )}
      {value.tombstone && (
        <p className="telemetry-warning">Retention: {value.tombstone}</p>
      )}
      {value.errorRecord?.errorId === errorId && value.errorRecord && (
        <aside>
          <h4>Selected failure · captured context</h4>
          <EventTable events={[value.errorRecord]} selectedError={errorId} />
        </aside>
      )}
      <div className="telemetry-toolbar">
        <button disabled={busy} onClick={() => load(0)}>
          Refresh / backfill from start
        </button>
        <button disabled={!next || busy} onClick={() => load(next)}>
          Load next retained page
        </button>
        {origin && <button onClick={lookupAction}>Originating action</button>}
      </div>
      {action && (
        <p>
          Action <code>{action.actionId}</code>:{" "}
          {action.traceIds.map((id) => (
            <button key={id} onClick={() => openTrace(id)}>
              {id.slice(0, 12)}
            </button>
          ))}
        </p>
      )}
      {value.linkedTraceIds?.map((id) => (
        <button key={id} onClick={() => openTrace(id)}>
          Related trace {id.slice(0, 12)}
        </button>
      ))}
      <details onToggle={(e) => setRelationships(e.currentTarget.open)}>
        <summary>Span relationships and shared-work links</summary>
        {relationships && (
          <ul>
            {spans.slice(0, 100).map((e) => (
              <li key={e.spanId}>
                <code>{e.spanId}</code> · {e.nodeId?.split("/").at(-1)} /{" "}
                {e.stageId} ←{" "}
                <code>{e.parentSpanId || "originating span"}</code>
              </li>
            ))}
            {all
              .filter((e) => e.type === "span_link")
              .slice(0, 100)
              .map((e) => (
                <li key={e.id}>
                  Shared work: <code>{e.spanId}</code> →{" "}
                  <code>{e.linkedSpanId}</code> in trace{" "}
                  <button onClick={() => openTrace(e.linkedTraceId || traceId)}>
                    {e.linkedTraceId || traceId}
                  </button>
                </li>
              ))}
          </ul>
        )}
        {spans.length > 100 && (
          <p>
            First 100 loaded span relationships shown. Exact links remain in
            captured records.
          </p>
        )}
      </details>
      {all.length >= LIMITS.trace && (
        <p className="telemetry-warning">
          Display limited to the newest {LIMITS.trace} loaded records. Older
          loaded records may be outside this display window.
        </p>
      )}
      <EventTable
        events={all.slice(page * 100, page * 100 + 100)}
        openTrace={openTrace}
        selectedError={errorId}
      />
      <div className="telemetry-toolbar">
        <button disabled={!page} onClick={() => setPage((p) => p - 1)}>
          Previous display page
        </button>
        <span>
          Display page {page + 1} / {Math.max(1, Math.ceil(all.length / 100))}
        </span>
        <button
          disabled={(page + 1) * 100 >= all.length}
          onClick={() => setPage((p) => p + 1)}
        >
          Next display page
        </button>
      </div>
      <p className="telemetry-note">
        Rows retain capture timestamps and within-span sequence order.
        Parent/span links show causality; row order across processes does not
        prove it. Byte counts, when present, belong to the observed boundary.
      </p>
    </section>
  );
}
