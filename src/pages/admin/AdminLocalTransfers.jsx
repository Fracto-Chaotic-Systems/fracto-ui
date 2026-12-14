import { Component } from "react";
import AdminBackend from "../../backend/AdminBackend.jsx";
import AppText from "../../AppText.jsx";
import {
  LOCAL_SERVER_TRANSFER_TEXT as text,
  MESH_SYNC_TEXT,
  INSTRUMENT_TRANSFER_TEXT,
} from "../../text/AdminText.jsx";
import AdminDatabaseSync from "./AdminDatabaseSync.jsx";
import AdminInstrumentTransfer from "./AdminInstrumentTransfer.jsx";
import {
  healthy_transfer_peers,
  normalize_transfer_url,
} from "./TransferPeerHealth.js";

const empty = () => ({ loading: true, peers: [], selected: "", error: "" });

/** This server owns outgoing actions; each feature has its own trusted targets. */
export default class AdminLocalTransfers extends Component {
  state = { meshes: empty(), instruments: empty() };
  requests = { meshes: 0, instruments: 0 };
  features = () =>
    this.props.kind ? [this.props.kind] : ["meshes", "instruments"];
  componentDidMount() {
    this.active = true;
    this.source_startup_id = this.props.local_health?.startup_id;
    for (const kind of this.features()) void this.load(kind);
  }
  componentWillUnmount() {
    this.active = false;
  }
  componentDidUpdate(previous) {
    if (
      previous.local_health === this.props.local_health &&
      previous.remote_health === this.props.remote_health
    )
      return;
    const startup_id = this.props.local_health?.startup_id;
    const restarted =
      startup_id &&
      this.source_startup_id &&
      startup_id !== this.source_startup_id;
    if (startup_id) this.source_startup_id = startup_id;
    for (const kind of this.features())
      if (!this.state[kind].loading && (this.state[kind].error || restarted))
        void this.load(kind);
    const next = {};
    for (const kind of this.features())
      if (
        this.state[kind].selected &&
        !this.available_peers(kind).includes(this.state[kind].selected)
      )
        next[kind] = { ...this.state[kind], selected: "" };
    if (Object.keys(next).length) this.setState(next);
  }
  load = async (kind) => {
    const request = ++this.requests[kind];
    this.setState((state) => ({
      [kind]: { ...state[kind], loading: true, error: "" },
    }));
    try {
      const result = await (kind === "meshes"
        ? AdminBackend.mesh_sync_peers()
        : AdminBackend.instrument_transfer_peers());
      if (
        !Array.isArray(result.peers) ||
        (kind === "instruments" && result.protocol_version !== 1)
      )
        throw new Error();
      const urls = result.peers.map((peer) =>
        kind === "meshes" ? peer : peer?.peer,
      );
      if (
        urls.some((url) => typeof url !== "string" || !/^https?:\/\//.test(url))
      )
        throw new Error();
      const normalized = urls.map(normalize_transfer_url);
      if (normalized.some((url) => !url)) throw new Error();
      const peers = [...new Set(normalized)].filter(
        (url) => url !== normalize_transfer_url(this.props.source_url || ""),
      );
      if (this.active && request === this.requests[kind])
        this.setState((state) => ({
          [kind]: {
            loading: false,
            peers,
            selected: peers.includes(state[kind].selected)
              ? state[kind].selected
              : "",
            error: "",
          },
        }));
    } catch {
      if (this.active && request === this.requests[kind])
        this.setState((state) => ({
          [kind]: {
            ...state[kind],
            peers: [],
            selected: "",
            loading: false,
            error: text.error,
          },
        }));
    }
  };
  select = (kind, selected) => {
    if (selected && !this.available_peers(kind).includes(selected)) return;
    this.setState((state) => ({ [kind]: { ...state[kind], selected } }));
  };
  available_peers = (kind) =>
    healthy_transfer_peers(
      this.state[kind].peers,
      this.props.source_url,
      this.props.local_health,
      this.props.remote_health,
    );
  render_feature = (kind) => {
    const state = this.state[kind];
    const peers = this.available_peers(kind);
    const labels = Object.fromEntries(
      Object.entries(this.props.server_labels || {}).map(([url, label]) => [
        normalize_transfer_url(url),
        label,
      ]),
    );
    const selected = peers.includes(state.selected) ? state.selected : "";
    const title =
      kind === "meshes"
        ? MESH_SYNC_TEXT.title
        : AppText.get(INSTRUMENT_TRANSFER_TEXT.title);
    return (
      <fieldset key={kind} style={{ margin: "1rem 0", padding: "0.75rem" }}>
        <legend>{title}</legend>
        <label>
          {kind === "meshes" ? text.mesh_target : text.instrument_target}{" "}
          <select
            aria-label={
              kind === "meshes" ? text.mesh_target : text.instrument_target
            }
            value={selected}
            disabled={state.loading}
            onChange={(event) => this.select(kind, event.target.value)}
          >
            <option value="">{text.choose}</option>
            {peers.map((url) => (
              <option key={url} value={url} title={url}>
                {labels[url] || url}
              </option>
            ))}
          </select>
        </label>{" "}
        {state.loading && <p role="status">{text.loading}</p>}
        {state.error && <p role="alert">{state.error}</p>}
        {!state.loading && !state.error && !peers.length && <p>{text.empty}</p>}
        {!selected && peers.length > 0 && <p>{text.choose_note}</p>}
        {selected &&
          (kind === "meshes" ? (
            <AdminDatabaseSync
              key={`meshes:${selected}`}
              server_url={selected}
              kind="meshes"
            />
          ) : (
            <AdminInstrumentTransfer
              key={`instruments:${selected}`}
              server_url={selected}
              source_url={this.props.source_url || ""}
              connection_state={this.props.remote_health}
            />
          ))}
      </fieldset>
    );
  };
  render() {
    if (this.props.kind)
      return (
        <>
          <p>{text.note}</p>
          {this.render_feature(this.props.kind)}
        </>
      );
    return (
      <section
        aria-label={text.title}
        style={{
          borderTop: "1px solid #ccc",
          marginTop: "1rem",
          paddingTop: "1rem",
        }}
      >
        <h2>{text.title}</h2>
        <p>{text.note}</p>
        {this.render_feature("meshes")}
        {this.render_feature("instruments")}
      </section>
    );
  }
}
