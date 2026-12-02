import { Component } from "react";
import AdminBackend from "../../backend/AdminBackend.jsx";
import AppText from "../../AppText.jsx";
import { LOCAL_SERVER_TRANSFER_TEXT as text, MESH_SYNC_TEXT, INSTRUMENT_TRANSFER_TEXT, ASSET_FILE_TRANSFER_TEXT } from "../../text/AdminText.jsx";
import AdminDatabaseSync from "./AdminDatabaseSync.jsx";
import AdminInstrumentTransfer from "./AdminInstrumentTransfer.jsx";

const empty = () => ({ loading: true, peers: [], selected: "", error: "" });
const normalize = url => url.replace(/\/+$/, "");

/** This server owns outgoing actions; each feature has its own trusted targets. */
export default class AdminLocalTransfers extends Component {
  state = { meshes: empty(), instruments: empty(), assets: empty() };
  requests = { meshes: 0, instruments: 0, assets: 0 };
  componentDidMount() {
    this.active = true;
    void this.load("meshes");
    void this.load("instruments");
    void this.load("assets");
  }
  componentWillUnmount() { this.active = false; }
  load = async kind => {
    const request = ++this.requests[kind];
    this.setState(state => ({ [kind]: { ...state[kind], loading: true, error: "" } }));
    try {
      const result = await (kind === "meshes" ? AdminBackend.mesh_sync_peers() : kind === "assets" ? AdminBackend.asset_file_transfer_peers() : AdminBackend.instrument_transfer_peers());
      if (!Array.isArray(result.peers) || (kind !== "meshes" && result.protocol_version !== 1)) throw new Error();
      const urls = result.peers.map(peer => kind === "meshes" ? peer : peer?.peer);
      if (urls.some(url => typeof url !== "string" || !/^https?:\/\//.test(url))) throw new Error();
      const peers = [...new Set(urls.map(normalize))].filter(url => url !== normalize(this.props.source_url || ""));
      if (this.active && request === this.requests[kind]) this.setState(state => ({ [kind]: { loading: false, peers, selected: peers.includes(state[kind].selected) ? state[kind].selected : "", error: "" } }));
    } catch {
      if (this.active && request === this.requests[kind]) this.setState(state => ({ [kind]: { ...state[kind], loading: false, error: text.error } }));
    }
  };
  select = (kind, selected) => {
    if (selected && !this.state[kind].peers.includes(selected)) return;
    this.setState(state => ({ [kind]: { ...state[kind], selected } }));
  };
  render_feature = kind => {
    const state = this.state[kind];
    const title = kind === "meshes" ? MESH_SYNC_TEXT.title : AppText.get((kind === "assets" ? ASSET_FILE_TRANSFER_TEXT : INSTRUMENT_TRANSFER_TEXT).title);
    const target = kind === "meshes" ? text.mesh_target : kind === "assets" ? text.asset_target : text.instrument_target;
    return <fieldset key={kind} style={{ margin: "1rem 0", padding: "0.75rem" }}>
      <legend>{title}</legend>
      <label>
        {target}{" "}
        <select aria-label={target} value={state.selected} disabled={state.loading} onChange={event => this.select(kind, event.target.value)}>
          <option value="">{text.choose}</option>
          {state.peers.map(url => <option key={url} value={url}>{url}</option>)}
        </select>
      </label>{" "}
      <button type="button" disabled={state.loading} onClick={() => this.load(kind)}>{text.reload}</button>
      {state.loading && <p role="status">{text.loading}</p>}
      {state.error && <p role="alert">{state.error}</p>}
      {!state.loading && !state.error && !state.peers.length && <p>{text.empty}</p>}
      {!state.selected && state.peers.length > 0 && <p>{text.choose_note}</p>}
      {state.selected && (kind === "meshes"
        ? <AdminDatabaseSync key={`meshes:${state.selected}`} server_url={state.selected} kind="meshes" />
        : <AdminInstrumentTransfer key={`${kind}:${state.selected}`} kind={kind} server_url={state.selected} source_url={this.props.source_url || ""} />)}
    </fieldset>;
  };
  render() {
    return <section aria-label={text.title} style={{ borderTop: "1px solid #ccc", marginTop: "1rem", paddingTop: "1rem" }}>
      <h2>{text.title}</h2>
      <p>{text.note}</p>
      {this.render_feature("assets")}
      {this.render_feature("meshes")}
      {this.render_feature("instruments")}
    </section>;
  }
}
