import React, { Component } from "react";
import PropTypes from "prop-types";
import AppText from "../../AppText.jsx";
import { MESH_OPERATION_TEXT as TEXT } from "../../text/TilesText.jsx";
import TilesBackend from "../../backend/TilesBackend.jsx";

const text = (k) => AppText.get(TEXT[k]);
const area = (params) =>
  params
    ? {
        focal_point: { x: params.focal_point_x, y: params.focal_point_y },
        scope: params.scope,
        aspect_ratio: params.aspect_ratio,
      }
    : null;
const coord = (v) => Number(v.toPrecision(10)).toString();
export const regionName = (r) =>
  r
    ? [
        coord(r.focal_point.x) + ", " + coord(r.focal_point.y),
        coord(r.scope) + " × " + coord(r.scope * r.aspect_ratio),
      ].join(" · ")
    : text("allIndex");
export const levels = (t) =>
  t.first === t.last ? String(t.first) : t.first + "–" + t.last;

export default class MeshTargetManager extends Component {
  static propTypes = {
    params: PropTypes.object,
    draft: PropTypes.object,
    queue: PropTypes.object,
    assigned: PropTypes.array,
    allowed: PropTypes.bool,
    refresh: PropTypes.func.isRequired,
  };
  form = React.createRef();
  state = {
    first: this.props.draft?.level ?? this.props.assigned?.[0] ?? 2,
    last: this.props.draft?.level ?? this.props.assigned?.at(-1) ?? 10,
    area: this.props.draft ? "captured" : "current",
    priority: "last",
  };
  componentDidUpdate(prev) {
    if (this.props.draft && prev.draft !== this.props.draft) {
      const { level } = this.props.draft;
      this.form.current?.scrollIntoView({ block: "nearest" });
      this.setState({
        first: level,
        last: level,
        area: "captured",
        error: null,
      });
    }
  }
  componentDidMount() {
    this.unmounted = false;
  }
  componentWillUnmount() {
    this.unmounted = true;
    this.request?.abort();
  }
  change = async (action, fields = {}) => {
    const { queue, allowed } = this.props;
    if (!allowed || !queue || this.request) return;
    const request = (this.request = new AbortController());
    const timeout = setTimeout(() => request.abort(), 12000);
    this.setState({ pending: true, error: null });
    try {
      await TilesBackend.mesh_targets(
        { revision: queue.revision, action, ...fields },
        request.signal,
      );
    } catch (e) {
      if (!this.unmounted)
        this.setState({
          error: e.status === 409 ? "targetConflict" : "actionError",
        });
    } finally {
      clearTimeout(timeout);
      this.request = null;
      if (!this.unmounted) {
        this.setState({ pending: false });
        this.props.refresh();
      }
    }
  };
  render() {
    const { params, draft, queue, allowed } = this.props;
    const { first, last, priority, pending, error } = this.state;
    const region =
      this.state.area === "all"
        ? null
        : area(this.state.area === "current" ? params : draft?.params);
    const disabled = !queue || !allowed || pending;
    const items = queue?.targets || [];
    const valid =
      Number.isInteger(+first) &&
      Number.isInteger(+last) &&
      +first >= 2 &&
      +first <= +last &&
      +last <= 34 &&
      (!this.props.assigned ||
        this.props.assigned.some((n) => n >= +first && n <= +last)) &&
      (this.state.area === "all" || region);
    const input = (key) => (
      <label>
        {text(key)}{" "}
        <input
          type="number"
          min="2"
          max="34"
          required
          value={this.state[key]}
          onChange={(e) => this.setState({ [key]: e.target.value })}
        />
      </label>
    );
    return (
      <article>
        <div className="line">
          <strong>{text("targetQueue")}</strong>
          {queue && (
            <button
              disabled={disabled}
              onClick={() => this.change(queue.paused ? "resume" : "pause")}
            >
              {text(queue.paused ? "resumeQueue" : "pauseQueue")}
            </button>
          )}
        </div>
        <p className="hint">{text("queueHint")}</p>
        <form
          ref={this.form}
          onSubmit={(e) => {
            e.preventDefault();
            if (valid)
              this.change("add", {
                first: +first,
                last: +last,
                region,
                priority,
              });
          }}
        >
          <div className="line">
            <label>
              {text("targetArea")}{" "}
              <select
                value={this.state.area}
                onChange={(e) => this.setState({ area: e.target.value })}
              >
                <option value="current">{text("currentView")}</option>
                {draft && (
                  <option value="captured">{text("capturedView")}</option>
                )}
                <option value="all">{text("allIndex")}</option>
              </select>
            </label>
            {input("first")}
            {input("last")}
            <label>
              {text("priority")}{" "}
              <select
                value={priority}
                onChange={(e) => this.setState({ priority: e.target.value })}
              >
                <option value="first">{text("topPriority")}</option>
                <option value="last">{text("endPriority")}</option>
              </select>
            </label>
            <button
              type="submit"
              className="primary"
              disabled={disabled || !valid}
            >
              {text("addTarget")}
            </button>
          </div>
          <p className="hint">
            {region
              ? regionName(region)
              : this.state.area === "all"
                ? text("allIndex")
                : text("needView")}
          </p>
        </form>
        {error && <p role="alert">{text(error)}</p>}
        {queue && (
          <>
            {!items.length && <p>{text("emptyQueue")}</p>}
            {items[0]?.id === "default" && <p>{text("defaultQueue")}</p>}
            <ol>
              {items.map((t, i) => (
                <li key={t.id}>
                  <div className="line">
                    <strong>
                      {text("levelLabel")} {levels(t)}
                    </strong>{" "}
                    <span>{regionName(t.region)}</span>
                    {queue.scanning?.id === t.id && !queue.paused && (
                      <b>
                        {text("scanning")} {queue.scanning.level}
                      </b>
                    )}
                    <div className="controls">
                      {["up", "down", "remove"].map((a) => (
                        <button
                          key={a}
                          disabled={
                            disabled ||
                            (a === "up" && i === 0) ||
                            (a === "down" && i === items.length - 1)
                          }
                          aria-label={text(a) + " " + (i + 1)}
                          onClick={() => this.change(a, { id: t.id })}
                        >
                          {text(a)}
                        </button>
                      ))}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
      </article>
    );
  }
}
