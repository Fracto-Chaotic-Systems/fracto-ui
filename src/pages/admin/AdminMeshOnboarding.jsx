import React, { Component } from "react";
import { AdminBackend } from "../../backend/AdminBackend.jsx";
import { meshAccessError } from "./meshAccessError.js";
import { MESH_ONBOARDING_TEXT as t } from "../../text/AdminText.jsx";

const requestId = () =>
  globalThis.crypto.randomUUID?.() ||
  Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
const failure = (error) =>
  meshAccessError(error) || t.errors[error.code] || t.unavailable;

export default class AdminMeshOnboarding extends Component {
  state = { address: "", group: "", code: "" };
  componentDidMount() {
    this.mounted = true;
    this.refresh();
    this.timer = setInterval(() => this.refresh(), 5000);
  }
  componentWillUnmount() {
    this.mounted = false;
    clearInterval(this.timer);
  }
  refresh = async () => {
    if (this.reading || this.state.saving) return;
    this.reading = true;
    const sequence = (this.sequence = (this.sequence || 0) + 1);
    try {
      const view = await AdminBackend.mesh_levels("status", {});
      if (this.mounted && sequence === this.sequence)
        this.setState((state) => ({
          view,
          address:
            state.address ||
            view.local.membership?.address ||
            view.local.membership?.invitation?.url ||
            globalThis.location?.origin ||
            "",
          ...(view.local.membership?.invitation?.used
            ? { invitation: null }
            : {}),
        }));
    } catch (error) {
      if (this.mounted && sequence === this.sequence)
        this.setState({ error: failure(error) });
    } finally {
      this.reading = false;
    }
  };
  action = async (action, body = {}) => {
    this.sequence = (this.sequence || 0) + 1;
    this.setState({ saving: true, error: null, message: null });
    try {
      const result = await AdminBackend.mesh_levels(
        "membership/" + action,
        body,
      );
      if (!this.mounted) return;
      if (action === "invite")
        this.setState({ invitation: result, message: t.invitation_ready });
      else
        this.setState({
          view: result,
          code: "",
          message:
            action === "join"
              ? result.local?.membership?.join?.phase === "accepted"
                ? t.request_sent
                : null
              : action === "cancel"
                ? t.cancelled
                : result.membership_result === "aborted"
                  ? t.aborted
                  : t.updated,
        });
      this.setState({ saving: false });
      await this.refresh();
    } catch (error) {
      if (this.mounted) this.setState({ saving: false, error: failure(error) });
    }
  };
  render() {
    const { view, address, group, code, invitation, saving, error, message } =
      this.state;
    const local = view?.local,
      membership = local?.membership;
    if (!local)
      return (
        <section aria-label={t.title}>
          <h3>{t.title}</h3>
          {error && <p role="alert">{error}</p>}
        </section>
      );
    const pending = local.membership_pending;
    const canJoin =
      local.levels.length === 0 &&
      (!local.members || local.members.length === 1) &&
      !pending &&
      !local.busy;
    const canInvite = !pending && !local.hold && !local.pending;
    return (
      <section aria-label={t.title}>
        <h3>{t.title}</h3>
        <p>{t.help}</p>
        <p>
          {t.identity}: <code>{local.id}</code>
        </p>
        <label>
          {t.address}{" "}
          <input
            aria-label={t.address}
            type="url"
            value={address}
            disabled={saving || pending}
            onChange={(event) => this.setState({ address: event.target.value })}
          />
        </label>
        <p>{t.address_help}</p>
        <fieldset disabled={saving || pending}>
          <legend>{t.invite_title}</legend>
          <button
            type="button"
            disabled={!canInvite || !address.trim()}
            onClick={() => this.action("invite", { url: address.trim() })}
          >
            {t.invite}
          </button>
          {invitation && !membership?.invitation?.used && (
            <div>
              <p>{t.copy_help}</p>
              <label>
                {t.invitation_code}{" "}
                <input
                  aria-label={t.invitation_code}
                  readOnly
                  value={invitation.code}
                  onFocus={(event) => event.target.select()}
                />
              </label>
              <p>{t.expires}</p>
            </div>
          )}
        </fieldset>
        <fieldset disabled={saving || !canJoin}>
          <legend>{t.join_title}</legend>
          <label>
            {t.group_address}{" "}
            <input
              aria-label={t.group_address}
              type="url"
              value={group}
              onChange={(event) => this.setState({ group: event.target.value })}
            />
          </label>{" "}
          <label>
            {t.join_code}{" "}
            <input
              aria-label={t.join_code}
              type="password"
              autoComplete="off"
              value={code}
              onChange={(event) => this.setState({ code: event.target.value })}
            />
          </label>{" "}
          <button
            type="button"
            disabled={!address.trim() || !group.trim() || !code.trim()}
            onClick={() =>
              this.action("join", {
                url: address.trim(),
                group_url: group.trim(),
                code: code.trim(),
                request_id: requestId(),
              })
            }
          >
            {t.join}
          </button>
        </fieldset>
        {!canJoin && !membership?.join && <p>{t.requires_pause}</p>}
        {membership?.join && (
          <div>
            <p role="status">
              {t.join_state[membership.join.phase] || t.pending}
            </p>
            {membership.join.error &&
              membership.join.phase === "requesting" && (
                <p role="alert">
                  {t.errors[membership.join.error] || t.unavailable}
                </p>
              )}
            {["requesting", "accepted"].includes(membership.join.phase) &&
              !membership.transaction && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => this.action("cancel")}
                >
                  {t.cancel}
                </button>
              )}
          </div>
        )}
        {pending && <p role="status">{t.pending}</p>}
        {membership?.requests?.length > 0 && (
          <div>
            <h4>{t.requests}</h4>
            <ul>
              {membership.requests.map((request) => (
                <li key={request.id}>
                  <p>
                    {request.candidate.url} · {request.candidate.id}
                  </p>
                  <button
                    type="button"
                    disabled={
                      saving ||
                      pending ||
                      local.busy ||
                      request.phase !== "requested"
                    }
                    onClick={() => this.action("approve", { id: request.id })}
                  >
                    {t.approve}
                  </button>{" "}
                  <button
                    type="button"
                    disabled={
                      saving || pending || request.phase !== "requested"
                    }
                    onClick={() => this.action("reject", { id: request.id })}
                  >
                    {t.reject}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
        <button type="button" disabled={saving} onClick={this.refresh}>
          {t.refresh}
        </button>
      </section>
    );
  }
}
