import React, { useEffect, useState } from "react";
import styled from "styled-components";
import AppText from "../../AppText.jsx";
import { MESH_MAP_TEXT as TEXT } from "../../text/TilesText.jsx";
import TilesBackend from "../../backend/TilesBackend.jsx";

const label = (k) => AppText.get(TEXT[k]);
const date = (ms) => new Date(ms).toLocaleString();
const Registry = styled.section`
  margin: 0.5rem;
  max-width: 68rem;
  text-align: left;
  color: #31454e;
  font-size: 0.86rem;
  border: 1px solid #bac7cc;
  border-radius: 6px;
  background: white;
  header,
  footer,
  .actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  header,
  footer {
    padding: 0.6rem 0.8rem;
    background: #f3f7f8;
  }
  header strong {
    margin-right: auto;
  }
  p {
    margin: 0.7rem 0.8rem;
    line-height: 1.45;
  }
  button,
  select {
    font: inherit;
    padding: 0.3rem 0.6rem;
    background: white;
    color: #173e50;
    border: 1px solid #9eb2bb;
    border-radius: 4px;
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .scroll {
    overflow: auto;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    padding: 0.6rem 0.8rem;
    border-top: 1px solid #d4dfe3;
    vertical-align: top;
    text-align: left;
  }
  code {
    overflow-wrap: anywhere;
  }
  summary {
    cursor: pointer;
    color: #08675c;
    text-decoration: underline;
  }
  details div {
    margin-top: 0.5rem;
    line-height: 1.5;
    min-width: 12rem;
  }
  [role="alert"] {
    color: #953610;
  }
`;

export default function MeshFailureRegistry() {
  const [status, setStatus] = useState("open");
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [pending, setPending] = useState(false);
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((n) => n + 1);
  useEffect(() => {
    if (pending) return;
    const controller = new AbortController();
    let timer;
    const load = async () => {
      try {
        const result = await TilesBackend.mesh_work(
          "failures?" + new URLSearchParams({ status, page }),
          "GET",
          AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
        );
        if (!controller.signal.aborted) {
          setData(result);
          setError(null);
        }
      } catch {
        if (!controller.signal.aborted) setError("unavailable");
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(load, 10000);
      }
    };
    load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [status, page, pending, revision]);
  const change = async (action, row) => {
    setPending(true);
    setNotice(null);
    try {
      const { count } = await TilesBackend.mesh_failure_action(
        { action, code: row?.code, job: row?.job },
        AbortSignal.timeout(15000),
      );
      if (action.startsWith("retry"))
        setNotice(label("queuedCount") + " · " + count);
    } catch (e) {
      setNotice(label(e.status === 409 ? "conflict" : "changeError"));
    } finally {
      setPending(false);
      refresh();
    }
  };
  const select = (filter, index) => {
    setStatus(filter);
    setPage(index);
    setData(null);
    setNotice(null);
    setError(null);
  };
  const disabled = pending || !!error;
  return (
    <Registry>
      <header>
        <strong>{label("registry")}</strong>
        <select
          aria-label={label("filter")}
          disabled={pending}
          value={status}
          onChange={(e) => select(e.target.value, 0)}
        >
          {["open", "dismissed", "resolved"].map((v) => (
            <option key={v} value={v}>
              {label(v)}
            </option>
          ))}
        </select>
        <button disabled={pending} onClick={refresh}>
          {label("refresh")}
        </button>
        {status === "open" && (
          <button
            disabled={disabled || !data?.retryableCount}
            onClick={() => change("retry-all")}
          >
            {label("retryAll")} ({data?.retryableCount ?? 0})
          </button>
        )}
      </header>
      <p>{label("failureHint")}</p>
      {error && <p role="alert">{label(error)}</p>}
      {notice && <p role="status">{notice}</p>}
      {!data && !error && <p>{label("loadingFailures")}</p>}
      {data && (
        <>
          {data.rows.length === 0 ? (
            <p>{label("emptyFailures")}</p>
          ) : (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "tile",
                      "level",
                      "reason",
                      "attempts",
                      "last",
                      "actions",
                    ].map((k) => (
                      <th key={k}>{label(k)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.code + r.job}>
                      <td>
                        <code>{r.code}</code>
                      </td>
                      <td>{r.level}</td>
                      <td>
                        {label(r.reason)}
                        {r.source_code && <div>{label("sourceTile")} <code>{r.source_code}</code></div>}
                        <details>
                          <summary>{label("inspect")}</summary>
                          <div>
                            {label(
                              r.diagnostic === "legacy_review"
                                ? "legacyHint"
                                : r.diagnostic,
                            )}
                            <br />
                            {label("first")} · {date(r.first_at)}
                            {r.closed_at != null && (
                              <>
                                <br />
                                {label("closed")} · {date(r.closed_at)}
                              </>
                            )}
                            <br />
                            {r.client && <>{label("reportingClient")} · <code>{r.client}</code><br /></>}
                            {label("job")} · <code>{r.job}</code>
                          </div>
                        </details>
                      </td>
                      <td>{r.attempts}</td>
                      <td>{date(r.last_at)}</td>
                      <td>
                        <div className="actions">
                          {r.status === "queued" ? (
                            label("queued")
                          ) : r.status === "resolved" ? (
                            label("resolved")
                          ) : !r.assigned ? (
                            label("unassigned")
                          ) : r.status === "dismissed" ? (
                            <button
                              disabled={disabled}
                              onClick={() => change("reopen", r)}
                            >
                              {label("reopen")}
                            </button>
                          ) : (
                            <>
                              {r.ready && label("ready")}
                              <button
                                disabled={disabled || !r.retryable}
                                onClick={() => change("retry", r)}
                              >
                                {label("retry")}
                              </button>
                              {r.source_code && (
                                <button disabled={disabled} onClick={() => change("retry-source", r)}>
                                  {label("retrySource")}
                                </button>
                              )}
                              <button
                                disabled={disabled}
                                onClick={() => change("dismiss", r)}
                              >
                                {label("dismiss")}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <footer>
            {label("records")} · {data.total} · {label("queued")} ·{" "}
            {data.queued}
            {data.total > 25 && (
              <>
                <button
                  disabled={pending || !data.page}
                  onClick={() => select(status, data.page - 1)}
                >
                  {label("previous")}
                </button>
                {label("page")} {data.page + 1}
                <button
                  disabled={pending || (data.page + 1) * 25 >= data.total}
                  onClick={() => select(status, data.page + 1)}
                >
                  {label("next")}
                </button>
              </>
            )}
          </footer>
        </>
      )}
    </Registry>
  );
}
