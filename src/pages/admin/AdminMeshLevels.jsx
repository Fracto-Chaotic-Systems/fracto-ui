import React, { Component } from "react";
import PropTypes from "prop-types";
import { AdminBackend } from "../../backend/AdminBackend.jsx";
import { check_division } from "@fracto/sdk/terrain/LevelAssignment.js";
import { MESH_LEVEL_TEXT as t } from "../../text/AdminText.jsx";

const parse = (value) =>
  value.trim()
    ? value.split(",").map((v) => (/^\d+$/.test(v.trim()) ? Number(v) : NaN))
    : [];
const describe = (s) =>
  s.pending
    ? t.pending
    : s.levels === null
      ? t.unrestricted
      : s.levels.join(", ") || t.idle;

export default class AdminMeshLevels extends Component {
  static propTypes = {
    url: PropTypes.string,
    localName: PropTypes.string,
    remoteName: PropTypes.string,
  };
  state = { local: "", remote: "" };
  componentDidMount() {
    this.mounted = true;
    if (this.props.url) this.request();
  }
  componentWillUnmount() {
    this.mounted = false;
  }
  request = async (division) => {
    const { pair } = this.state;
    this.setState({ loading: true, error: null, saved: false });
    try {
      const result = await AdminBackend.mesh_levels(
        division ? "save" : "status",
        {
          server_url: this.props.url,
          ...(division && {
            local: division[0],
            remote: division[1],
            local_revision: pair.local.revision,
            remote_revision: pair.remote.revision,
          }),
        },
      );
      if (this.mounted)
        this.setState({
          loading: false,
          pair: result,
          local: result.local.levels?.join(", ") ?? "",
          remote: result.remote.levels?.join(", ") ?? "",
          saved: !!division,
        });
    } catch (e) {
      if (this.mounted)
        this.setState({
          loading: false,
          pair: null,
          error: division
            ? t.interrupted
            : [401, 403].includes(e.status)
              ? t.admin
              : t.unavailable,
        });
    }
  };
  render() {
    const { url, localName, remoteName } = this.props;
    const { local, remote, pair, loading, saved, error } = this.state;
    if (!url) return <p>{t.select}</p>;
    let division, invalid;
    try {
      division = check_division(parse(local), parse(remote));
    } catch (e) {
      invalid = e.code === "overlapping_mesh_levels" ? t.overlap : t.invalid;
    }
    const busy = pair && (pair.local.busy || pair.remote.busy);
    const pending = pair && (pair.local.pending || pair.remote.pending);
    return (
      <section aria-label={t.title}>
        <h3>{t.title}</h3>
        {pair && (
          <>
            <p>{t.help}</p>
            {["local", "remote"].map((key, i) => (
              <p key={key}>
                <label>
                  <strong>{i ? remoteName : localName}</strong> (
                  {i ? url : globalThis.location?.origin}) · {t.current}{" "}
                  {describe(pair[key])}
                  <br />
                  <input
                    type="text"
                    placeholder={i ? "13" : "12"}
                    value={this.state[key]}
                    disabled={loading}
                    onChange={(e) =>
                      this.setState({ [key]: e.target.value, saved: false })
                    }
                  />
                </label>
              </p>
            ))}
            {pending && <p role="alert">{t.retry}</p>}
            {busy && <p role="status">{t.busy}</p>}
            {invalid && <p role="alert">{invalid}</p>}
            <button
              type="button"
              disabled={
                loading ||
                busy ||
                !!invalid ||
                (!local.trim() && !remote.trim())
              }
              onClick={() => this.request(division)}
            >
              {t.save}
            </button>{" "}
          </>
        )}
        <button type="button" disabled={loading} onClick={() => this.request()}>
          {loading ? t.loading : t.reload}
        </button>
        {saved && <p role="status">{t.saved}</p>}
        {error && <p role="alert">{error}</p>}
      </section>
    );
  }
}
