import TilesBackend from "../../backend/TilesBackend.jsx";
import AdminMeshOnboarding from "./AdminMeshOnboarding.jsx";
import React, { Component } from "react";
import PropTypes from "prop-types";
import { AdminBackend } from "../../backend/AdminBackend.jsx";
import { normalize_levels } from "@fracto/sdk/terrain/LevelAssignment.js";
import { meshAccessError } from "./meshAccessError.js";
import { MESH_LEVEL_TEXT as t } from "../../text/AdminText.jsx";

const parse = (value) =>
  normalize_levels(
    value.trim()
      ? value.split(",").map((v) => (/^\d+$/.test(v.trim()) ? Number(v) : NaN))
      : [],
  );
const levels = (value) =>
  value === null
    ? t.unrestricted
    : value === undefined
      ? t.unknown
      : value.join(", ") || t.idle;
const address = (value) => value?.replace(/\/+$/, "");

export default class AdminMeshLevels extends Component {
  static propTypes = {
    url: PropTypes.string,
    localName: PropTypes.string,
    remoteName: PropTypes.string,
  };
  state = { value: "", dirty: false };
  componentDidMount() {
    this.mounted = true;
    this.request();
    this.timer = setInterval(() => this.request(false), 10000);
  }
  componentWillUnmount() {
    this.mounted = false;
    this.monitor?.abort();
    clearInterval(this.timer);
  }
  // Delivery status is independent of editing duty. A slow or unavailable
  // tiles service must never prevent an operator from saving assignments.
  monitorReplication = async () => {
    if (this.tuning) return;
    this.monitor?.abort();
    this.monitor = new AbortController();
    const { signal } = this.monitor;
    try {
      const result = await TilesBackend.mesh_production(signal);
      if (!signal.aborted && this.mounted)
        this.setState({
          replication: result.replication?.stats ?? null,
          copySettings: result.replication?.settings,
          copyLimits: result.replication?.limits,
        });
    } catch {
      if (!signal.aborted && this.mounted) this.setState({ replication: null });
    }
  };
  saveCopies = async () => {
    const draft = this.state.copyDraft;
    if (!draft || this.tuning || this.props.url) return;
    this.tuning = true;
    this.monitor?.abort();
    this.setState({ copySaving: true, copyError: null });
    try {
      const { settings } = await AdminBackend.mesh_levels("replication", draft);
      if (this.mounted)
        this.setState({
          copySettings: settings,
          copyDraft: null,
          copySaved: true,
        });
    } catch (error) {
      if (this.mounted)
        this.setState({
          copyError:
            meshAccessError(error) ||
            (error.code === "mesh_settings_changed"
              ? t.copyChanged
              : t.copyFailed),
        });
    } finally {
      this.tuning = false;
      if (this.mounted) {
        this.setState({ copySaving: false });
        void this.monitorReplication();
      }
    }
  };
  renderCopies() {
    const {
      copyLimits,
      copySettings,
      copyDraft,
      copySaving,
      copySaved,
      copyError,
    } = this.state;
    if (this.props.url || !copyLimits || !copySettings) return null;
    const { batch, parallel, revision } = copySettings;
    const draft = copyDraft ?? { batch, parallel, revision };
    const changed = draft.revision !== revision;
    const valid = ["batch", "parallel"].every(
      (key) =>
        Number.isInteger(draft[key]) &&
        draft[key] >= 1 &&
        draft[key] <= copyLimits[key],
    );
    const field = (key, label) => (
      <label>
        {label} (1–{copyLimits[key]}){" "}
        <input
          type="number"
          min={1}
          max={copyLimits[key]}
          step={1}
          value={draft[key]}
          onChange={({ target }) =>
            this.setState({
              copyDraft: {
                ...draft,
                [key]: target.value === "" ? "" : Number(target.value),
              },
              copyError: null,
              copySaved: false,
            })
          }
        />
      </label>
    );
    return (
      <fieldset disabled={copySaving}>
        <legend>{t.copyTuning}</legend>
        <p>{t.copyHelp}</p>
        {field("batch", t.copyBatch)} {field("parallel", t.copyParallel)}{" "}
        <button
          type="button"
          onClick={this.saveCopies}
          disabled={!valid || changed || !copyDraft || copySaving}
        >
          {copySaving ? t.copySaving : t.copyApply}
        </button>{" "}
        {copyDraft && (
          <button
            type="button"
            onClick={() =>
              this.setState({
                copyDraft: null,
                copyError: null,
                copySaved: false,
              })
            }
          >
            {t.copyReset}
          </button>
        )}
        {(changed || copyError) && (
          <p role="alert">{changed ? t.copyChanged : copyError}</p>
        )}
        {copySaved && <p role="status">{t.copySaved}</p>}
      </fieldset>
    );
  }
  request = async (reload = true) => {
    if (this.requesting || this.state.saving) return;
    this.requesting = true;
    const sequence = (this.sequence = (this.sequence || 0) + 1);
    if (reload) this.setState({ loading: true });
    try {
      const view = await AdminBackend.mesh_levels("status", {});
      if (
        this.mounted &&
        sequence === this.sequence &&
        view.local?.operator_v3?.enabled
      )
        void this.monitorReplication();
      if (this.mounted && sequence === this.sequence)
        this.setState((state) => ({
          view,
          loading: false,
          ...(reload || !state.dirty
            ? { value: view.local.levels.join(", "), dirty: false }
            : {}),
          ...(reload ? { error: null } : {}),
        }));
    } catch (error) {
      if (this.mounted && sequence === this.sequence)
        this.setState({
          loading: false,
          error:
            meshAccessError(error) || t.errors[error.code] || t.unavailable,
        });
    } finally {
      this.requesting = false;
    }
  };
  save = async () => {
    this.sequence = (this.sequence || 0) + 1;
    const { view, value } = this.state;
    this.setState({ saving: true, progress: null, error: null, saved: false });
    try {
      const levels = parse(value);
      const mode = view.local.operator_v3?.local ? { local: true } : {};
      if (view.local.operator_v3) {
        const prepare = (level, offset = 0) =>
          AdminBackend.mesh_levels("prepare", {
            ...mode,
            level,
            offset,
            expected_revision: view.local.revision,
          });
        await prepare(0);
        for (const level of levels) {
          if (view.local.levels.includes(level)) continue;
          let offset = 0;
          while (this.mounted) {
            const { scanned, count } = await prepare(level, offset);
            if (!(scanned > offset && scanned <= count))
              throw Error("Invalid mesh preparation response");
            if (scanned < count)
              this.setState({ progress: { level, scanned, count } });
            offset = scanned;
            if (offset === count) break;
          }
        }
      }
      if (!this.mounted) return;
      const result = await AdminBackend.mesh_levels("save", {
        ...mode,
        levels,
        expected_revision: view.local.revision,
        membership_revision: view.local.membership_revision,
        request_id:
          globalThis.crypto.randomUUID?.() ||
          Array.from(
            globalThis.crypto.getRandomValues(new Uint8Array(16)),
            (byte) => byte.toString(16).padStart(2, "0"),
          ).join(""),
      });
      if (this.mounted)
        this.setState({
          view: result,
          value: result.local.levels.join(", "),
          dirty: false,
          saving: false,
          saved: result.operation.phase === "committed",
        });
    } catch (error) {
      if (this.mounted)
        this.setState({
          saving: false,
          error:
            meshAccessError(error) || t.errors[error.code] || t.interrupted,
          conflict: error.details,
        });
    }
  };
  render() {
    const { url, localName, remoteName } = this.props;
    const { view, value, loading, saving, saved, error, conflict } = this.state;
    const local = view?.local;
    const remote =
      url &&
      view?.members.find((member) => address(member.url) === address(url));
    const stats = this.state.replication;
    const problem = stats?.lastIssue;
    let invalid = false;
    let adding = false;
    try {
      const desired = parse(value);
      if (desired.includes(2) && local?.operator_v3) invalid = true;
      adding =
        local?.operator_v3?.local &&
        local.operator_v3.enabled &&
        desired.length > local.levels.length &&
        local.levels.every((n) => desired.includes(n));
    } catch {
      invalid = true;
    }
    return (
      <section aria-label={t.title}>
        <h3>{t.title}</h3>
        {url ? (
          <>
            <p>
              {remoteName}: {remote ? levels(remote.levels) : t.unavailable}
            </p>
            <p>
              <a href={url} target="_blank" rel="noreferrer">
                {t.open_remote}
              </a>
            </p>
          </>
        ) : (
          local && (
            <>
              <p>
                {local.operator_v3?.local
                  ? t.localHelp
                  : local.operator_v3
                    ? t.operatorHelp
                    : t.help}
              </p>
              {saving && this.state.progress && (
                <p role="status">
                  {t.preparing} {this.state.progress.level} ·{" "}
                  {this.state.progress.scanned} / {this.state.progress.count}
                </p>
              )}
              <p>
                {localName} · {t.current}: {levels(local.levels)}
              </p>
              <p>
                {t.effective}: {levels(local.effective_levels)}
              </p>
              <label>
                {t.title}{" "}
                <input
                  aria-label={t.title}
                  value={value}
                  disabled={saving || local.pending || local.membership_pending}
                  onChange={(event) =>
                    this.setState({
                      value: event.target.value,
                      dirty: true,
                      saved: false,
                    })
                  }
                />
              </label>{" "}
              <button
                type="button"
                disabled={
                  loading ||
                  saving ||
                  local.pending ||
                  local.membership_pending ||
                  (local.busy && !adding) ||
                  invalid
                }
                onClick={this.save}
              >
                {t.save}
              </button>{" "}
              <button
                type="button"
                disabled={
                  saving ||
                  local.pending ||
                  local.membership_pending ||
                  local.busy
                }
                onClick={() =>
                  this.setState({ value: "", dirty: true, saved: false })
                }
              >
                {t.pause}
              </button>
              {invalid && <p role="alert">{t.invalid}</p>}
              {(local.pending || local.membership_pending) && (
                <p role="status">{t.pending}</p>
              )}
              {local.hold && (
                <p role="status">{t.errors[local.hold] || t.retry}</p>
              )}
              {local.busy && (
                <p role="status">
                  {local.operator_v3?.local ? t.localBusy : t.busy}
                </p>
              )}
              <table>
                <caption>{t.members}</caption>
                <thead>
                  <tr>
                    <th>{t.server}</th>
                    <th>{t.current}</th>
                    <th>{t.effective}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{localName || t.this_server}</td>
                    <td>{levels(local.levels)}</td>
                    <td>{levels(local.effective_levels)}</td>
                  </tr>
                  {view.members.map((member) => (
                    <tr key={member.url}>
                      <td>
                        <a href={member.url}>{member.url}</a>
                      </td>
                      <td>{levels(member.levels)}</td>
                      <td>
                        {member.reachable
                          ? levels(member.effective_levels)
                          : t.unreachable}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )
        )}
        {local?.operator_v3?.enabled && (
          <section aria-label={t.delivery}>
            <h4>{t.delivery}</h4>
            {stats ? (
              <>
                <p>
                  {t.queuedCopies} {stats.pending} · {t.retryCopies}{" "}
                  {stats.retrying} · {t.conflictCopies} {stats.conflicts}
                </p>
                <p>
                  {t.lastCopy}{" "}
                  {stats.lastSync
                    ? new Date(stats.lastSync).toLocaleString()
                    : t.noCopy}
                </p>
                {this.renderCopies()}
                {problem && (
                  <p role="status">
                    {t.deliveryIssue} {new Date(problem.at).toLocaleString()} ·{" "}
                    {t.copyLevel} {problem.level} · {problem.code} ·{" "}
                    {problem.issue}{" "}
                    {t.deliveryHelp[problem.issue] || t.deliveryFallback}
                  </p>
                )}
              </>
            ) : (
              <p>{t.deliveryUnknown}</p>
            )}
          </section>
        )}
        {view?.issue && (
          <p role="alert">
            {local?.operator_v3?.local && !local.hold
              ? [t.peerWarning, view.issue.code, t.errors[view.issue.code]]
                  .filter(Boolean)
                  .join(" ")
              : meshAccessError({ code: view.issue.code }) ||
                t.errors[view.issue.code] ||
                t.unavailable}
            {view.issue.details?.peer ? ` (${view.issue.details.peer})` : ""}
          </p>
        )}
        <button
          type="button"
          disabled={loading || saving}
          onClick={() => this.request()}
        >
          {loading ? t.loading : t.reload}
        </button>
        {!url && <AdminMeshOnboarding />}
        {saved && <p role="status">{t.saved}</p>}
        {error && (
          <p role="alert">
            {error}
            {conflict?.levels ? ` (${conflict.levels.join(", ")})` : ""}
          </p>
        )}
      </section>
    );
  }
}
