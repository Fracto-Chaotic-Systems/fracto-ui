import { useCallback, useEffect, useState } from "react";
import styled from "styled-components";
import { service_origin } from "../../utils/service_origin.jsx";
import { request_json } from "../../backend/BackendUtils.jsx";
import { configuration_change } from "../../backend/ServerConfiguration.js";
import { SERVER_CONFIG_TEXT as T } from "../../text/AdminText.jsx";

const Panel = styled.section`
  max-width: 100%;
  .config-controls { display:flex; gap:.7rem; flex-wrap:wrap; align-items:center; margin:1rem 0; }
  .config-scroll { overflow:auto; max-height:65vh; }
  table { border-collapse:collapse; width:100%; font-size:.85rem; }
  td, th { text-align:left; vertical-align:top; padding:.65rem; border-bottom:1px solid #ccd7df; }
  th { background:#edf4fb; position:sticky; top:0; z-index:1; }
  td:first-child { min-width:18rem; overflow-wrap:anywhere; }
  td { min-width:12rem; max-width:27rem; overflow-wrap:anywhere; }
  input, select, textarea { font:inherit; max-width:100%; box-sizing:border-box; }
  input[type=text], input[type=password], input[type=number], textarea { width:100%; padding:.4rem; }
  small { display:block; margin-top:.3rem; color:#526778; }
  .config-warning { padding:.8rem; background:#fff4d8; border:1px solid #dbc68d; margin:1rem 0; }
  .config-error { color:#a02020; }
  .config-ok { color:#236433; }
  pre { white-space:pre-wrap; overflow-wrap:anywhere; }
  button { padding:.4rem .7rem; cursor:pointer; }
`;

export default function AdminServerConfig({ server_url }) {
  const local = !server_url;
  const [status, setStatus] = useState(null), [error, setError] = useState(null);
  const [draft, setDraft] = useState({}), [filter, setFilter] = useState(""), [onlyIssues, setOnlyIssues] = useState(false);
  const [busy, setBusy] = useState(status === null), [applyLive, setApplyLive] = useState(true);
  const [message, setMessage] = useState(""), [validation, setValidation] = useState(null), [code, setCode] = useState("");
  const [requestId, setRequestId] = useState(null);
  const endpoint = service_origin("main") + "/server-config";
  const read = useCallback(async () => {
    const data = local ? await request_json(endpoint + "/status", { signal: AbortSignal.timeout(6000) })
      : await request_json(service_origin("admin") + "/server-config/remote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ server_url }), signal: AbortSignal.timeout(15000) });
    if (data.protocol !== 1 || !Array.isArray(data.variables)) throw Error("invalid_configuration_contract");
    return data;
  }, [endpoint, local, server_url]);
  const load = useCallback(async () => {
    setBusy(true); setError(null);
    try { setStatus(await read()); }
    catch (e) { setError(e); } finally { setBusy(false); }
  }, [read]);
  useEffect(() => {
    // AdminServers keys this editor by the selection, resetting drafts on remount.
    // Only request completion updates state; cleanup ignores obsolete responses.
    let active = true;
    void read().then(data => {
      if (active) { setStatus(data); setError(null); setBusy(false); }
    }).catch(e => {
      if (active) { setError(e); setBusy(false); }
    });
    return () => { active = false; };
  }, [read]);
  const identity = () => ({ server_id: status.server_id, boot_id: status.boot_id, expected_revision: status.revision });
  const post = (route, body) => request_json(endpoint + route, {
    method: "POST", headers: { "Content-Type": "application/json", "X-Fracto-Config-CSRF": status?.csrf || "" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(30000),
  });
  const edit = (name, action, value = "") => {
    setDraft(previous => {
      const next = { ...previous };
      if (action === "keep") delete next[name]; else next[name] = configuration_change(name, action, value);
      return next;
    });
    setRequestId(null); setValidation(null); setMessage("");
  };
  const run = async kind => {
    if (!local || !status?.local) return;
    setBusy(true); setError(null); setMessage("");
    try {
      if (kind === "validate") {
        const result = await post("/validate", { ...identity(), changes: Object.values(draft) });
        setValidation(result);
        setMessage(result.valid ? T.valid : T.validationFailed);
      } else if (kind === "save") {
        const id = requestId || crypto.randomUUID(); setRequestId(id);
        const result = await post("/save", { ...identity(), changes: Object.values(draft), request_id: id, apply_live: applyLive });
        setDraft({}); setRequestId(null); setValidation(null);
        setMessage(T.savedMessage + (result.failed?.length ? " " + result.failed.map(f => f.name + ": " + f.code).join("; ") : ""));
        await load();
      } else {
        const result = await post("/apply", identity());
        setMessage(result.failed?.map(f => f.name + ": " + f.code).join("; ") || T.savedMessage);
        await load();
      }
    } catch (e) { setError(e); setValidation(e.details?.issues ? { valid:false, issues:e.details.issues } : null); }
    finally { setBusy(false); }
  };
  const pair = async () => {
    setBusy(true); setError(null);
    try { await post("/pair", { code }); setCode(""); await load(); }
    catch (e) { setError(e); } finally { setBusy(false); }
  };
  const display = (v, value, present) => v.sensitive ? (present ? T.hidden : T.missing) : value ?? T.missing;
  const remoteLink = server_url && <a href={server_url} target="_blank" rel="noopener noreferrer">{T.open}</a>;
  const editable = local && status?.local && !!status?.csrf;
  const rows = (status?.variables || []).filter(v => v.name.toLowerCase().includes(filter.toLowerCase()) &&
    (!onlyIssues || v.pending || v.issues.length));
  return <Panel aria-label={T.title}>
    <h3>{T.title}</h3><p>{T.help}</p>
    {!local && <p>{T.remote} {remoteLink}</p>}
    {error && <p role="alert" className="config-error">{error.status === 409 ? T.conflict : error.code || T.unavailableMessage}</p>}
    {local && error?.code === "configuration_access_required" && <div className="config-warning">
      <h4>{T.pairTitle}</h4><p>{T.pairHelp}</p>
      {error.details?.pairing_available && <>
        <pre>node scripts/server_config.js pair{location.port === "3106" ? " --dev" : ""}</pre>
        <label>{T.pairCode}<input type="password" autoComplete="off" value={code} onChange={e => setCode(e.target.value)} /></label>
        <button disabled={busy || !code} onClick={pair}>{T.pair}</button>
      </>}
    </div>}
    <div className="config-controls">
      <button onClick={load} disabled={busy}>{T.refresh}</button>
      {status && <><input aria-label={T.search} placeholder={T.search} value={filter} onChange={e => setFilter(e.target.value)} />
        <label><input type="checkbox" checked={onlyIssues} onChange={e => setOnlyIssues(e.target.checked)} /> {T.issues}</label></>}
    </div>
    {message && <p role="status" className={validation?.valid === false ? "config-error" : "config-ok"}>{message}</p>}
    {validation?.issues?.length > 0 && <ul className="config-error">{validation.issues.map((i, n) => <li key={n}>{i.name}: {i.code}</li>)}</ul>}
    {status?.restart_required && <div className="config-warning"><p>{T.restart}</p>
      {local && <pre>node scripts/server_config.js restart{location.port === "3106" ? " --dev" : ""}</pre>}
    </div>}
    {status && Object.entries(status.services).some(([, s]) => !s.available) && <p className="config-warning">{T.unavailable}: {Object.entries(status.services).filter(([,s])=>!s.available).map(([name])=>name).join(", ")}</p>}
    {status && <div className="config-scroll"><table><thead><tr>
      <th>{T.variable}</th><th>{T.active}</th><th>{T.saved}</th><th>{T.edit}</th>
    </tr></thead><tbody>{rows.map(v => {
      const change = draft[v.name], action = change?.action || "keep";
      return <tr key={v.name}>
        <td><strong>{v.name}</strong><small>{v.description}</small><small>{T.source}: {v.source}</small>
          {(v.min !== undefined || v.max !== undefined) && <small>{T.bounds(v.min, v.max)}</small>}
          {!v.registered && <small>{T.unregistered}</small>}
          {v.issues.map((i,n) => <div key={n} className="config-error">{i.code}</div>)}
        </td>
        <td>{display(v, v.active, v.scopes?.main?.has_value)}<details><summary>{T.scopes}</summary>
          {Object.entries(v.scopes).map(([owner, value]) => <small key={owner}>{owner}: {display(v, value.value, value.has_value)}</small>)}
        </details></td>
        <td>{display(v, v.saved, v.has_value)}{v.default !== null && <small>{T.defaultLabel}: {v.default}</small>}
          {v.pending && <small className="config-error">{T.pending}</small>}
        </td>
        <td>{v.read_only || !editable ? <small>{T.readOnly}: {v.reason || T.remote}</small> : <>
          <select aria-label={v.name + " action"} value={action} disabled={busy} onChange={e => edit(v.name, e.target.value, v.sensitive ? "" : v.saved ?? v.default ?? "")}>
            {["keep", "set", "reset", "unset"].map(a => <option key={a} value={a}>{T[a]}</option>)}
          </select>
          {action === "set" && (v.type === "boolean" || v.type === "enum" ? <select aria-label={v.name} value={change.value} disabled={busy} onChange={e => edit(v.name, "set", e.target.value)}>
            <option value="">—</option>{(v.choices || ["true", "false"]).map(value => <option key={value} value={value}>{value}</option>)}
          </select> : <input aria-label={v.name} autoComplete="off" type={v.sensitive ? "password" : ["number","integer"].includes(v.type) ? "number" : "text"}
            min={v.min} max={v.max} step={v.type === "integer" ? 1 : "any"} disabled={busy}
            placeholder={v.sensitive ? T.secret : ""} value={change.value} onChange={e => edit(v.name, "set", e.target.value)} />)}
          <small>{v.application === "live" ? T.live : v.application === "image_rebuild" ? T.rebuild : T.restartLabel}</small>
        </>}</td>
      </tr>;
    })}</tbody></table>{!rows.length && <p>{T.empty}</p>}</div>}
    {editable && <div className="config-controls">
      <label><input type="checkbox" checked={applyLive} disabled={busy} onChange={e => { setApplyLive(e.target.checked); setRequestId(null); }} /> {T.apply}</label>
      <button disabled={busy || !Object.keys(draft).length} onClick={() => run("validate")}>{T.preview}</button>
      <button disabled={busy || !Object.keys(draft).length || !validation?.valid} onClick={() => run("save")}>{T.save}</button>
      <button disabled={busy || !Object.keys(draft).length} onClick={() => { setDraft({}); setValidation(null); setRequestId(null); }}>{T.clear}</button>
      <button disabled={busy || !status.pending_application} onClick={() => run("apply")}>{T.retry}</button>
    </div>}
  </Panel>;
}
