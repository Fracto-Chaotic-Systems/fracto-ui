import MeshPerformance from "./MeshPerformance.jsx";
import MeshTargetManager, { regionName, levels } from "./MeshTargetManager.jsx";
import React, { Component } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";
import MeshWorker from "./MeshBrowser.worker.js?worker";
import { mesh_browser_supported, assigned_meshes_complete } from "./MeshBrowserSupport.js";
import {
  TERRAIN_MESH_PROFILE,
  TERRAIN_MESH_PROFILE_V2,
  TERRAIN_MESH_PROFILE_V3,
} from "@fracto/sdk/terrain/Profile.js";
import { stable_json } from "@fracto/sdk/terrain/Identity.js";
import TilesBackend from "../../backend/TilesBackend.jsx";
import AppText from "../../AppText.jsx";
import {
  MESH_OPERATION_TEXT as TEXT,
  MESH_MAP_TEXT,
} from "../../text/TilesText.jsx";
import {
  PAGE_MODE_MANAGER,
  PAGE_MODE_AUTOMATION,
  PAGE_MODE_OPERATOR,
} from "../utils/PageAutomation.jsx";
import MeshGenerator from "./MeshGenerator.js";
import MeshPreviewQueue from "./MeshPreviewQueue.js";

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
  header .title {
    display: inline-flex;
    align-items: baseline;
    gap: 0.6rem;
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
  .line + .line {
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
  header .details-link {
    padding: 0;
    border: none;
    background: transparent;
    color: #08675c;
    text-decoration: underline;
    text-underline-offset: 0.15em;
  }
  [role="alert"] {
    color: #953610;
  }
  .production-layout {
    container-type: inline-size;
    text-align: center;
  }
  .run-stats {
    display: inline-flex;
    flex-direction: column;
    gap: 0.65rem;
    width: 15rem;
    margin: 0 1.5rem 0 0;
    text-align: left;
    vertical-align: top;
  }
  .run-stats .count {
    margin: 0;
    text-align: center;
  }
  .run-stats > span {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    overflow-wrap: anywhere;
  }
  .run-stats b {
    text-align: right;
  }
  .run-stats + .workspace {
    width: calc(100% - 16.5rem);
  }
  @container (max-width: 42rem) {
    .run-stats {
      margin: 0 0 1rem;
      max-width: 100%;
    }
    .run-stats + .workspace {
      display: block;
      width: 100%;
      margin: auto;
    }
  }
  .workspace {
    display: inline-block;
    width: 100%;
    max-width: 40rem;
    vertical-align: top;
    text-align: center;
  }
  .workspace .line,
  .workspace .controls,
  .workspace label {
    justify-content: center;
  }
  .count {
    font-size: 1rem;
    color: #536776;
    margin: 0 0 0.65rem;
  }
  .count b,
  .count output {
    font-size: 1.25rem;
    font-weight: 600;
  }
  .workspace progress {
    display: block;
    margin: 0.65rem auto 0.3rem;
  }
  .workspace .controls {
    width: 100%;
  }
  .workspace button {
    min-width: 8rem;
  }
  .workspace .progress-count {
    min-height: 1.5em;
  }
`;
const metric = (key, value) => (
  <span key={key}>
    {label(key)} <b>{typeof value === "string" ? value : num(value)}</b>
  </span>
);

const SPOOL_KEY = "fracto.mesh.preview.minimum";
const stored_minimum = () => {
  try {
    const value = Number(window.localStorage.getItem(SPOOL_KEY));
    return value >= 500 && value <= 5000 ? value : 1000;
  } catch {
    return 1000;
  }
};

export default class MeshProductionPanel extends Component {
  static propTypes = {
    onLevels: PropTypes.func,
    mode: PropTypes.string,
    params: PropTypes.object,
    draft: PropTypes.object,
  };
  state = {
    client: { stage: "idle" },
    status: null,
    spoolMinimum: stored_minimum(),
  };
  previews = new MeshPreviewQueue((previewFrame, committed) => {
    if (this.alive) this.setState({ previewFrame }, committed);
  });
  generator = new MeshGenerator({
    onPreview: (metadata, data) => this.previews.push(metadata, data),
    request: TilesBackend.mesh_work,
    blockRequest: TilesBackend.mesh_block,
    worker: () => new MeshWorker(),
    profile: (profile) =>
      stable_json(profile) ===
      stable_json(
        profile?.version === 3 ? TERRAIN_MESH_PROFILE_V3 : profile?.version === 2 ? TERRAIN_MESH_PROFILE_V2 : TERRAIN_MESH_PROFILE,
      ),
    notify: (client) => {
      if (!this.alive) return;
      if (client.stage === "stopped" || client.stage === "forbidden")
        this.previews.reset();
      this.setState({ client });
      if (
        client.stage === "loadingSource" &&
        (!this.state.status?.job || client.jobId !== this.state.status.job.id)
      )
        this.poll();
    },
  });
  componentDidMount() {
    this.alive = true;
    this.previews.minimum = this.state.spoolMinimum;
    this.poll();
  }
  componentDidUpdate(prev) {
    if (prev.mode !== this.props.mode) this.generator.stop();
  }
  componentWillUnmount() {
    this.alive = false;
    this.previews.reset();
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
      // Until this tab has a rate of its own, assume its part of the server's.
      const { clients, per_minute } = status.job ?? {};
      if (clients > 0 && per_minute > 0)
        this.previews.expect((60000 * clients) / per_minute);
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
  change_minimum = (event) => {
    const spoolMinimum = Number(event.target.value);
    this.previews.minimum = spoolMinimum;
    this.setState({ spoolMinimum });
    try {
      window.localStorage.setItem(SPOOL_KEY, String(spoolMinimum));
    } catch {
      // The choice then lasts for this visit only.
    }
  };
  render_spool(frame) {
    const { spoolMinimum } = this.state;
    const seconds = (ms) => (ms / 1000).toFixed(1) + " " + label("seconds");
    const spool = frame?.spool;
    return (
      <>
        {spool && (
          <p className="hint spool">
            {label("spool_every")} <b>{seconds(spool.dwell)}</b>
            {" · "}
            <b>{seconds(spool.behind)}</b> {label("spool_behind")}
            {" · "}
            {spool.tiles < 1.05 ? (
              label("spool_all")
            ) : (
              <>
                {label("spool_some")} <b>{spool.tiles.toFixed(1)}</b>
              </>
            )}
          </p>
        )}
        <label className="line">
          {label("spool_minimum")}
          <input
            type="range"
            min="500"
            max="5000"
            step="500"
            value={spoolMinimum}
            onChange={this.change_minimum}
          />
          <output>{seconds(spoolMinimum)}</output>
        </label>
      </>
    );
  }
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
    const { status: s, client: c, offline, pending, actionError } = this.state;
    if (!s)
      return (
        <Panel>
          <header>{label(offline ? "unavailable" : "checking")}</header>
        </Panel>
      );
    const { job: j, recovery: r, queue } = s;
    const complete = !offline && assigned_meshes_complete(s);
    const idle = complete ? "assignedComplete" : "noActive";
    const auto = this.props.mode === PAGE_MODE_AUTOMATION;
    const manager = this.props.mode === PAGE_MODE_MANAGER;
    const showBrowserStats =
      !manager && Boolean(c.active || c.completed || c.failed);
    const batch = j?.target_id
      ? metric("batch", `${num(j.processed)}/${num(j.total)}`)
      : null;
    const first = queue?.targets[0];
    // Manual selections are already complete jobs. Discovery splits a run
    // into many jobs, so never substitute the batch size for a missing total.
    const run =
      j && !j.target_id
        ? { total: j.total, processed: j.processed, levels: [j.level] }
        : !queue?.counting && (j || auto || manager)
          ? queue?.run
          : null;
    const progress = run?.total ? run : null;
    const frame = c.frame && !c.frame.metadata.window_sha256
      ? c.frame
      : this.state.previewFrame;
    const bounds = frame?.metadata.bounds;
    // Use a consistent relief across levels. The full navigator scope can
    // dwarf a single tile when automation is scanning the whole index.
    const previewScope = bounds ? (bounds.right - bounds.left) * 10 : 1;
    const supported = mesh_browser_supported();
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
    const runControls = (
      <>
        <progress
          value={queue?.counting ? undefined : (progress?.processed ?? 0)}
          max={progress?.total || 1}
          aria-label={label("production")}
        />
        <div className="line progress-count">
          {progress && (
            <>
              <output>
                {num(progress.processed)} / {num(progress.total)} ·{" "}
                {Math.floor((progress.processed * 100) / progress.total)}%
              </output>
              {metric(
                "remaining",
                Math.max(0, progress.total - progress.processed),
              )}
            </>
          )}
        </div>
        {!manager && (
          <div className="line">
            {blocked && <span role="status">{label(blocked)}</span>}
            {!blocked && (
              <div className="controls">
                {!c.active ? (
                  <button
                    className="primary"
                    disabled={
                      offline || (!j && auto && (!first || queue?.paused))
                    }
                    onClick={() =>
                      this.generator.start(
                        auto,
                        s.fresh?.profile?.version,
                        s.blocks?.version === 1 &&
                          typeof DecompressionStream !== "undefined" &&
                          typeof AbortSignal.any === "function" &&
                          !new URLSearchParams(window.location.search).has("singleMesh"),
                      )
                    }
                  >
                    {label(
                      ["paused", "sourceStopped"].includes(c.stage)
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
        )}
      </>
    );
    return (
      <Panel aria-label={label("production")}>
        <header>
          <span className="title">
            <strong>{label("production")}</strong>
            {(s.performance ? ["details", "performance", "info"] : ["details", "info"]).map((section) => (
              <button
                key={section}
                type="button"
                className="details-link"
                aria-expanded={this.state.openSection === section}
                onClick={() =>
                  this.setState(({ openSection }) => ({
                    openSection: openSection === section ? null : section,
                  }))
                }
              >
                {label(section + "Link")}
              </button>
            ))}
          </span>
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
          {s.workers?.waiting > 0 && metric("queuedClients", s.workers.waiting)}
          {s.invalid > 0 && metric("invalidCount", s.invalid)}
        </header>
        {c.sourceFailure && (
          <article role="alert">
            {label("sourceStopped")} <code>{c.sourceFailure.source_code}</code>
            {" · "}{label("blockedMesh")} <code>{c.sourceFailure.code}</code>
            <p>{AppText.get(MESH_MAP_TEXT[c.sourceFailure.diagnostic])}</p>
            <p>{label("sourceResume")}</p>
          </article>
        )}
        {queue?.source_gaps?.length > 0 && (
          <p role="status">{label("sourceGaps")}{" "}
            {queue.source_gaps.map(row => label("levelLabel") + " " + row.level +
              " (" + num(row.total) + ")").join(", ")}
          </p>
        )}
        {this.state.openSection === "performance" && (
          <MeshPerformance data={s.performance} workers={s.workers} job={j} label={label} />
        )}
        {this.state.openSection === "info" &&
          (auto ? (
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
              {queue?.waiting && !complete && !j && !queue.paused && first && (
                <p>{label("autoWaiting")}</p>
              )}
            </article>
          ) : (
            <article>{label(manager ? "queueHint" : "operatorHelp")}</article>
          ))}
        {this.state.openSection === "details" && (
          <article aria-label={label("details")}>
            {j ? (
              <>
                <div className="line">
                  {metric("clients", j.clients)}
                  {metric("rate", j.per_minute.toFixed(1))}
                  {metric("jobSaved", j.created + j.reused)}
                  {metric("held", j.held)}
                  {metric("jobFailed", j.failed)}
                </div>
                <div className="line">
                  {metric("queuedCount", j.queued)}
                  {metric("leased", j.leased)}
                  {metric("retried", j.retries)}
                  {metric("bytes", size(j.bytes))}
                </div>
                <p className="hint">{label("scopeNote")}</p>
              </>
            ) : (
              label(idle)
            )}
            <footer>
              <strong>{label(s.repairs ? "repairs" : "recovery")}</strong>
              {s.repairs && metric("queuedCount", s.repairs.total)}
              {metric("staleCount", s.stale)}
              {!s.repairs &&
                r &&
                [
                  "recoverable",
                  "recovered",
                  "regenerate",
                  "held",
                  "publishing",
                  "rolled_back",
                ].map((k) => metric(k, r[k]))}
            </footer>
            {s.repairs?.blocked && (
              <p>
                {label(
                  s.repairs.blocked === "paused"
                    ? "queuePaused"
                    : s.repairs.blocked,
                )}
              </p>
            )}
            {s.repairs?.levels
              .filter((row) => !row.assigned)
              .map((row) => (
                <p key={row.level}>
                  {label("levelLabel")} {row.level} ·{" "}
                  {AppText.get(MESH_MAP_TEXT.unassigned)} · {num(row.total)}
                </p>
              ))}
            {s.repairs?.deferred.map((row) => (
              <p key={row.code}>
                <code>{row.code}</code> ·{" "}
                {AppText.get(MESH_MAP_TEXT[row.reason] ?? TEXT[row.reason])} ·{" "}
                {label("retryAt")} {new Date(row.retry_at).toLocaleString()}
              </p>
            ))}
          </article>
        )}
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

        {s.enabled && (
          <article>
            <div className="production-layout">
              {showBrowserStats && (
                <div className="run-stats">
                  <p className="count">{label("meshStats")}</p>
                  {c.accepted != null && metric("accepted", c.accepted)}
                  {metric("built", c.completed)}
                  {c.accepted != null && metric("replicatedTotal", s.replication?.stats?.stored ?? 0)}
                  {batch}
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
                  {metric(
                    "averageMeshSize",
                    c.averageBytes != null
                      ? (c.averageBytes / 1024).toFixed(1) + " KiB"
                      : "—",
                  )}
                </div>
              )}

              <div className="workspace">
                {progress ? (
                  <p className="count">
                    {label(
                      j?.paused
                        ? "paused"
                        : progress.finished
                          ? "runFinished"
                          : "runTotal",
                    )}{" "}
                    <b>{num(progress.total)}</b>{" "}
                    {label(
                      progress.levels.length > 1
                        ? "tilesAcrossLevels"
                        : progress.total === 1
                          ? "tileAtLevel"
                          : "tilesAtLevel",
                    )}{" "}
                    <b>{progress.levels.join(", ")}</b>
                  </p>
                ) : (
                  <p className="count">
                    {label(
                      complete ? idle : queue?.counting
                        ? "countingRun"
                        : j || c.current
                          ? "activeJob"
                          : "noActive",
                    )}
                  </p>
                )}
                {!manager && !blocked ? (
                  <React.Suspense
                    fallback={
                      <>
                        <p>{label("preview_loading")}</p>
                        {runControls}
                      </>
                    }
                  >
                    <Preview frame={frame} scope={previewScope}>
                      {runControls}
                      {this.render_spool(frame)}
                    </Preview>
                  </React.Suspense>
                ) : (
                  runControls
                )}
              </div>
            </div>
            {j && (
              <>
                {(!j.target_id || manage) && (
                  <div className="line">
                    {!j.target_id && (
                      <strong>
                        {label("manual")} ·{" "}
                        {label(j.paused ? "paused" : "activeJob")}
                      </strong>
                    )}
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
                )}
                {!showBrowserStats && batch && (
                  <div className="line">{batch}</div>
                )}
              </>
            )}
            {actionError && <p role="alert">{label("actionError")}</p>}
          </article>
        )}
        {(!s.enabled || (manager && blocked && blocked !== "managerMode")) && (
          <article>{label(blocked)}</article>
        )}
      </Panel>
    );
  }
}
