import MeshTargetManager, { regionName, levels } from "./MeshTargetManager.jsx";
import React, { Component } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";
import MeshWorker from "@fracto/sdk/terrain/BrowserMesh.worker.js?worker";
import { TERRAIN_MESH_PROFILE } from "@fracto/sdk/terrain/Profile.js";
import { stable_json } from "@fracto/sdk/terrain/Identity.js";
import TilesBackend from "../../backend/TilesBackend.jsx";
import AppText from "../../AppText.jsx";
import { MESH_OPERATION_TEXT as TEXT } from "../../text/TilesText.jsx";
import {
  PAGE_MODE_MANAGER,
  PAGE_MODE_AUTOMATION,
  PAGE_MODE_OPERATOR,
} from "../utils/PageAutomation.jsx";
import MeshGenerator from "./MeshGenerator.js";

const Preview = React.lazy(() => import("./MeshTilePreview.jsx"));
const label = (key) => AppText.get(TEXT[key]);
const num = (value) => (value ?? 0).toLocaleString();
const size = (value) => ((value || 0) / 1048576).toFixed(1) + " MiB";
const Panel = styled.section`
  margin: 0.5rem;
  text-align: left;
  font-size: 0.86rem;
  max-width: 68rem;
  border: 1px solid #bac7cc;
  border-radius: 6px;
  background: #fff;
  color: #31454e;
  overflow: hidden;
  header,
  footer,
  .line {
    display: flex;
    gap: 0.55rem 1rem;
    flex-wrap: wrap;
    align-items: center;
  }
  header,
  footer {
    padding: 0.55rem 0.8rem;
    background: #f3f7f8;
  }
  header strong {
    margin-right: auto;
  }
  article {
    padding: 0.7rem 0.8rem;
    border-top: 1px solid #d4dfe3;
  }
  input,
  select {
    background: white;
    color: inherit;
    border: 1px solid #9eb2bb;
    border-radius: 4px;
    padding: 0.32rem;
    font: inherit;
  }
  input[type="number"] {
    width: 4.3rem;
  }
  form,
  ol {
    margin: 0.65rem 0;
  }
  ol {
    padding-left: 1.6rem;
  }
  li {
    border-top: 1px solid #d4dfe3;
    padding: 0.45rem 0;
    overflow-wrap: anywhere;
  }
  li .controls {
    margin-left: auto;
  }
  .line + .line,
  details {
    margin-top: 0.55rem;
  }
  .hint {
    color: #536776;
    margin: 0.35rem 0 0;
  }
  .controls {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
  }
  output,
  b {
    font-variant-numeric: tabular-nums;
    color: #143e50;
  }
  progress {
    width: 100%;
    height: 9px;
    accent-color: #147565;
    margin: 0.55rem 0;
  }
  button {
    font: inherit;
    font-weight: 500;
    cursor: pointer;
    border: 1px solid #9eb2bb;
    border-radius: 4px;
    background: white;
    color: #173e50;
    padding: 0.32rem 0.65rem;
  }
  button.primary {
    background: #146554;
    border-color: #146554;
    color: white;
  }
  button:disabled {
    opacity: 0.55;
    cursor: default;
  }
  button:hover:not(:disabled) {
    box-shadow: 0 0 0 2px #b4d8ce;
  }
  summary {
    cursor: pointer;
  }
  [role="alert"] {
    color: #953610;
  }
  .preview {
    overflow: auto;
  }
`;
const metric = (key, value) => (
  <span key={key}>
    {label(key)} <b>{typeof value === "string" ? value : num(value)}</b>
  </span>
);

export default class MeshProductionPanel extends Component {
  static propTypes = {
    onLevels: PropTypes.func,
    mode: PropTypes.string,
    params: PropTypes.object,
    draft: PropTypes.object,
  };
  state = { client: { stage: "idle" }, status: null };
  generator = new MeshGenerator({
    request: TilesBackend.mesh_work,
    worker: () => new MeshWorker(),
    profile: (profile) =>
      stable_json(profile) === stable_json(TERRAIN_MESH_PROFILE),
    notify: (client) => {
      if (!this.alive) return;
      this.setState({ client });
      if (client.stage === "loadingSource" && !this.state.status?.job)
        this.poll();
    },
  });
  componentDidMount() {
    this.alive = true;
    this.poll();
  }
  componentDidUpdate(prev) {
    if (prev.mode !== this.props.mode) this.generator.stop();
  }
  componentWillUnmount() {
    this.alive = false;
    clearTimeout(this.timer);
    this.controller?.abort();
    this.generator.stop();
  }
  poll = async () => {
    clearTimeout(this.timer);
    this.controller?.abort();
    const controller = (this.controller = new AbortController());
    const timeout = setTimeout(() => controller.abort(), 12000);
    let interval = 4500;
    try {
      const status = await TilesBackend.mesh_production(controller.signal);
      if (!this.alive || controller !== this.controller) return;
      this.props.onLevels?.(status.assigned_levels ?? null);
      if (!status.allowed || status.assigned_levels?.length === 0)
        this.generator.stop("forbidden");
      if (status.job || this.generator.run) interval = 1800;
      this.setState({ status, offline: false });
    } catch {
      if (this.alive && controller === this.controller)
        this.setState({ offline: true });
    } finally {
      clearTimeout(timeout);
      if (this.alive && controller === this.controller)
        this.timer = setTimeout(this.poll, interval);
    }
  };
  control = async (action) => {
    const id = this.state.status.job.id;
    if (action === "cancel" && !window.confirm(label("confirmCancel"))) return;
    this.setState({ pending: true, actionError: false });
    try {
      await TilesBackend.mesh_work(
        "jobs/" + encodeURIComponent(id) + "/" + action,
        "POST",
        AbortSignal.timeout(15000),
      );
    } catch {
      if (this.alive) this.setState({ actionError: true });
    } finally {
      if (this.alive) {
        this.setState({ pending: false });
        this.poll();
      }
    }
  };
  render() {
    const {
      status: s,
      client: c,
      offline,
      pending,
      actionError,
      showPreview,
    } = this.state;
    if (!s)
      return (
        <Panel>
          <header>{label(offline ? "unavailable" : "checking")}</header>
        </Panel>
      );
    const { job: j, recovery: r, queue } = s;
    const auto = this.props.mode === PAGE_MODE_AUTOMATION;
    const manager = this.props.mode === PAGE_MODE_MANAGER;
    const first = queue?.targets[0];
    const supported =
      globalThis.isSecureContext &&
      globalThis.Worker &&
      globalThis.CompressionStream &&
      globalThis.crypto?.subtle &&
      globalThis.AbortSignal?.timeout;
    const blocked = s.assignment_pending
      ? "divisionPending"
      : s.assigned_levels?.length === 0
        ? "divisionIdle"
        : !s.enabled
          ? "staged"
          : !s.allowed
            ? "forbidden"
            : this.props.mode === PAGE_MODE_MANAGER
              ? "managerMode"
              : !supported
                ? "unsupported"
                : null;
    const manage =
      s.allowed &&
      [PAGE_MODE_MANAGER, PAGE_MODE_OPERATOR].includes(this.props.mode);
    return (
      <Panel aria-label={label("production")}>
        <header>
          <strong>{label("production")}</strong>
          {s.assigned_levels && (
            <span>
              {s.assignment_pending
                ? label("divisionPending")
                : s.assigned_levels.length
                  ? label("divisionLevels") + " " + s.assigned_levels.join(", ")
                  : label("divisionIdle")}
            </span>
          )}
          {metric("readyCount", s.ready)}
          {s.invalid > 0 && metric("invalidCount", s.invalid)}
        </header>
        {offline && <article role="alert">{label("unavailable")}</article>}
        {manager && (
          <MeshTargetManager
            key={JSON.stringify(s.assigned_levels)}
            assigned={s.assigned_levels}
            params={this.props.params}
            draft={this.props.draft}
            queue={queue}
            allowed={s.allowed && !offline}
            refresh={this.poll}
          />
        )}
        {auto && (
          <article>
            <strong>{label("automationTitle")}</strong>
            <p className="hint">{label("autoHelp")}</p>
            {queue && (
              <p>
                {queue.paused
                  ? label("queuePaused")
                  : !first
                    ? label("emptyQueue")
                    : first.id === "default"
                      ? label("wholeHint")
                      : label("autoNext") +
                        " · " +
                        label("levelLabel") +
                        " " +
                        levels(first) +
                        " · " +
                        regionName(first.region)}
              </p>
            )}
            {queue?.waiting && !j && !queue.paused && first && (
              <p>{label("autoWaiting")}</p>
            )}
          </article>
        )}
        {!manager && !auto && <article>{label("operatorHelp")}</article>}
        {s.enabled && (
          <article>
            {j ? (
              <>
                <div className="line">
                  <strong>
                    {label(j.target_id ? "batch" : "manual")} ·{" "}
                    {label("levelLabel")} {j.level} ·{" "}
                    {label(j.paused ? "paused" : "activeJob")}
                  </strong>
                  <output>
                    {num(j.processed)} / {num(j.total)}
                  </output>
                  {manage && (
                    <div className="controls">
                      <button
                        disabled={pending}
                        onClick={() =>
                          this.control(j.paused ? "resume" : "pause")
                        }
                      >
                        {label(j.paused ? "resumeJob" : "pauseJob")}
                      </button>
                      <button
                        disabled={pending}
                        onClick={() => this.control("cancel")}
                      >
                        {label("cancelJob")}
                      </button>
                    </div>
                  )}
                </div>
                <progress
                  value={j.processed}
                  max={j.total || 1}
                  aria-label={label("production")}
                />
                <div className="line">
                  {metric("remaining", j.total - j.processed)}
                  {metric("clients", j.clients)}
                  {metric("rate", j.per_minute.toFixed(1))}
                  {metric("jobSaved", j.created + j.reused)}
                  {metric("held", j.held)}
                  {metric("jobFailed", j.failed)}
                </div>
                <details>
                  <summary>{label("details")}</summary>
                  <div className="line">
                    {metric("queuedCount", j.queued)}
                    {metric("leased", j.leased)}
                    {metric("retried", j.retries)}
                    {metric("bytes", size(j.bytes))}
                  </div>
                  <p className="hint">{label("scopeNote")}</p>
                </details>
              </>
            ) : c.current ? (
              label("activeJob")
            ) : (
              label("noActive")
            )}
            {actionError && <p role="alert">{label("actionError")}</p>}
          </article>
        )}
        {!manager ? (
          <article>
            <div className="line">
              <strong>{label("browser")}</strong>
              <span role="status">
                {label(blocked || (c.draining ? "draining" : c.stage))}{" "}
                {c.current && <output>{c.current}</output>}
              </span>
              {!blocked && (
                <div className="controls">
                  {!c.active ? (
                    <button
                      className="primary"
                      disabled={
                        offline || (!j && auto && (!first || queue?.paused))
                      }
                      onClick={() => this.generator.start(auto)}
                    >
                      {label(
                        c.stage === "paused"
                          ? "resume"
                          : auto
                            ? "autoStart"
                            : "startClient",
                      )}
                    </button>
                  ) : (
                    <>
                      <button
                        disabled={c.draining}
                        onClick={() => this.generator.pause()}
                      >
                        {label("pauseClient")}
                      </button>
                      <button onClick={() => this.generator.stop()}>
                        {label(auto ? "autoStop" : "stopClient")}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
            {Boolean(c.active || c.completed || c.failed) && (
              <div className="line">
                {metric("built", c.completed)}
                {metric("failures", c.failed)}
                {metric(
                  "buildTime",
                  c.build == null ? "—" : Math.round(c.build) + " ms",
                )}
                {metric(
                  "uploadTime",
                  c.upload == null ? "—" : Math.round(c.upload) + " ms",
                )}
                {metric("rate", (c.rate || 0).toFixed(1))}
                {metric("uploaded", size(c.bytes))}
              </div>
            )}
            {c.preview && (
              <details
                className="preview"
                onToggle={(e) =>
                  this.setState({ showPreview: e.currentTarget.open })
                }
              >
                <summary>
                  {label("preview")} · {c.preview}
                </summary>
                {showPreview && (
                  <React.Suspense fallback={null}>
                    <Preview short_code={c.preview} scope={c.scope} />
                  </React.Suspense>
                )}
              </details>
            )}
          </article>
        ) : blocked && blocked !== "managerMode" ? (
          <article>{label(blocked)}</article>
        ) : null}
        <footer>
          <strong>{label("recovery")}</strong>
          {metric("staleCount", s.stale)}
          {r &&
            [
              "recoverable",
              "recovered",
              "regenerate",
              "held",
              "publishing",
              "rolled_back",
            ].map((k) => metric(k, r[k]))}
        </footer>
      </Panel>
    );
  }
}
