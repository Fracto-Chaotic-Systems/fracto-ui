import React, { Component } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";
import AdminBackend from "../../backend/AdminBackend.jsx";
import { meshAccessError } from "./meshAccessError.js";
import { MESH_SHARING_TEXT as t } from "../../text/AdminText.jsx";

const Panel = styled.section`
  margin: 1rem 0;
  border: 1px solid #c5d1d6;
  border-radius: 0.4rem;
  background: white;
  color: #263e49;
  padding: 1rem;
  text-align: left;
  h3,
  p {
    margin: 0 0 0.7rem;
  }
  header,
  .buttons,
  .fields {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.6rem 1rem;
  }
  header {
    justify-content: space-between;
  }
  .fields {
    align-items: end;
    margin: 0.75rem 0;
  }
  label {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }
  .fields label {
    display: grid;
    font-size: 0.88rem;
  }
  input,
  select,
  button {
    font: inherit;
  }
  input[type="number"],
  select,
  button {
    border: 1px solid #96acb6;
    border-radius: 0.25rem;
    padding: 0.35rem 0.55rem;
    background: white;
    color: inherit;
  }
  button {
    cursor: pointer;
  }
  button.primary {
    background: #146554;
    color: white;
    border-color: #146554;
  }
  button:disabled {
    opacity: 0.55;
    cursor: default;
  }
  .grid {
    overflow-x: auto;
    margin-top: 1rem;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.88rem;
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    padding: 0.38rem 0.6rem;
    border-bottom: 1px solid #dfe6e9;
    text-align: right;
  }
  th:first-child {
    text-align: left;
  }
  thead {
    background: #eff5f6;
  }
  .hint {
    font-size: 0.86rem;
    color: #536776;
    margin: 0.5rem 0;
  }
  [role="alert"] {
    color: #9a420e;
  }
`;
const canSend = (s) => s.enabled && s.direction !== "receive";
const canReceive = (s) => s.enabled && s.direction !== "send";
const format = (key, v) => {
  if (
    ["lastSync", "lastFailure", "lastCheck", "lastCheckFailure"].includes(key)
  )
    return v == null ? t.never : new Date(v).toLocaleString();
  if (!Number.isFinite(v)) return "—";
  if (key === "rate") return (v / 1024).toFixed(2) + " KiB/s";
  if (key === "bytes") return (v / 1048576).toFixed(2) + " MiB";
  return v.toLocaleString();
};
export default class AdminMeshSharing extends Component {
  static propTypes = {
    url: PropTypes.string.isRequired,
    localName: PropTypes.string,
    remoteName: PropTypes.string,
  };
  state = {};
  componentDidMount() {
    this.refresh();
  }
  componentWillUnmount() {
    this.cancel();
  }
  cancel = () => {
    clearTimeout(this.timer);
    this.controller?.abort();
  };
  refresh = async (settings) => {
    this.cancel();
    const controller = (this.controller = new AbortController());
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(12000),
    ]);
    if (settings) this.setState({ saving: true, message: null });
    try {
      const local = await AdminBackend.mesh_sharing(
        settings ? "save" : "status",
        this.props.url,
        signal,
        settings,
      );
      if (controller.signal.aborted) return;
      this.setState({
        local,
        error: null,
        saving: false,
        ...(settings && { draft: null, message: t.saved }),
      });
      let remoteError = null;
      const remote = await AdminBackend.mesh_sharing(
        "peer",
        this.props.url,
        signal,
      ).catch((e) => {
        remoteError = meshAccessError(e);
        return null;
      });
      if (!controller.signal.aborted) this.setState({ remote, remoteError });
    } catch (e) {
      if (controller.signal.aborted) return;
      const error =
        meshAccessError(e) ?? (e.status === 409 ? t.changed : t.unavailable);
      const denied =
        [401, 403].includes(e.status) || e.code === "sync_peer_not_configured";
      this.setState({
        error,
        saving: false,
        message: null,
        remote: null,
        remoteError: null,
        ...(denied && { draft: null, local: null }),
      });
    } finally {
      if (!controller.signal.aborted)
        this.timer = setTimeout(() => this.refresh(), 10000);
    }
  };
  edit = (key, value) =>
    this.setState((s) => ({
      draft: {
        ...(s.draft ?? s.local.settings),
        [key]: value,
        ...(key === "direction" &&
          value === "receive" && {
            batch: s.local.settings.batch,
            parallel: s.local.settings.parallel,
            retry: s.local.settings.retry,
          }),
      },
      message: null,
    }));
  render() {
    const { local, remote, error, draft, saving, message } = this.state;
    const settings = draft ?? local?.settings;
    const stale = draft && local.settings.revision !== draft.revision;
    const here = this.props.localName || t.local,
      there = this.props.remoteName || this.props.url;
    const columns = [local, remote];
    return (
      <Panel aria-label={t.title}>
        <header>
          <h3>{t.title}</h3>
          <button
            type="button"
            disabled={saving}
            onClick={() => this.refresh()}
          >
            {t.refresh}
          </button>
        </header>
        {error && <p role="alert">{error}</p>}
        {!local && !error && <p>{t.loading}</p>}
        {local && (
          <>
            <p className="hint">{local.operatorTuning ? t.tuningHelp : t.help}</p>
            {!local.operatorTuning && <form
              onSubmit={(e) => {
                e.preventDefault();
                if (draft && !saving && !stale && !error) this.refresh(draft);
              }}
            >
              <label>
                <input
                  type="checkbox"
                  disabled={saving}
                  checked={settings.enabled}
                  onChange={(e) => this.edit("enabled", e.target.checked)}
                />
                <strong>
                  {t.enable} {there}
                </strong>
              </label>
              <div className="fields">
                <label>
                  {t.direction}
                  <select
                    disabled={saving}
                    value={settings.direction}
                    onChange={(e) => this.edit("direction", e.target.value)}
                  >
                    {["both", "send", "receive"].map((k) => (
                      <option value={k} key={k}>
                        {t[k]}
                      </option>
                    ))}
                  </select>
                </label>
                {[
                  ["batch", 1, 8],
                  ["parallel", 1, 2],
                  ["retry", 5, 3600],
                ].map(([key, min, max]) => (
                  <label key={key}>
                    {t[key]} ({min}–{max})
                    <input
                      type="number"
                      required
                      min={min}
                      max={max}
                      step="1"
                      disabled={saving || settings.direction === "receive"}
                      value={settings[key]}
                      onChange={(e) =>
                        this.edit(
                          key,
                          e.target.value === "" ? "" : Number(e.target.value),
                        )
                      }
                    />
                  </label>
                ))}
              </div>
              <div className="buttons">
                <button
                  className="primary"
                  disabled={!draft || saving || !!stale || !!error}
                >
                  {saving ? t.saving : t.save}
                </button>
                <button
                  type="button"
                  disabled={saving || !draft}
                  onClick={() => {
                    this.setState({ draft: null, message: null });
                    this.refresh();
                  }}
                >
                  {t.reset}
                </button>
                {stale ? (
                  <span role="alert">{t.changed}</span>
                ) : (
                  message && <span role="status">{message}</span>
                )}
              </div>
            </form>}
            <div className="grid">
              <table>
                <thead>
                  <tr>
                    <th>{t.monitor}</th>
                    <th>
                      {here} → {there}
                    </th>
                    <th>
                      {there} → {here}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">{t.status}</th>
                    {columns.map((c, i) => (
                      <td key={i}>
                        {!c
                          ? t.unknown
                          : !canSend(c.settings)
                            ? t.off
                            : !columns[1 - i]
                              ? t.unknown
                              : !canReceive(columns[1 - i].settings)
                                ? t.blocked
                                : c.stats.active
                                  ? t.sending
                                  : t.on}
                      </td>
                    ))}
                  </tr>
                  {local.operatorTuning && ["batch", "parallel"].map(key => (
                    <tr key={key}>
                      <th scope="row">{key === "batch" ? t.batch : t.parallelBatches}</th>
                      {columns.map((column, index) => (
                        <td key={index}>{column?.settings[key] ?? "—"}</td>
                      ))}
                    </tr>
                  ))}
                  {[
                    "pending",
                    "active",
                    "retrying",
                    "stored",
                    "duplicates",
                    "failures",
                    "conflicts",
                    "bytes",
                    "rate",
                    "lastSync",
                    "lastFailure",
                    "lastCheck",
                    "checked",
                    "repairs",
                    "checkFailures",
                    "lastCheckFailure",
                  ].map((k) => (
                    <tr key={k}>
                      <th scope="row">{t[k]}</th>
                      {columns.map((c, i) => (
                        <td key={i}>{c ? format(k, c.stats[k]) : "—"}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="hint">
              {remote === null
                ? (this.state.remoteError ?? t.offline)
                : remote === undefined
                  ? t.checking
                  : t.polling}
            </p>
          </>
        )}
      </Panel>
    );
  }
}
