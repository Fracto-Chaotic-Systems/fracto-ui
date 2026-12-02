import { useEffect, useState } from "react";
import { AdminBackend } from "../../backend/AdminBackend.jsx";

const LIMIT = 32 * 1024 * 1024;
const errors = {
  transfer_engine_unsupported: "This database engine has no configured table-transfer adapter.",
  transfer_unsupported_column: "A selected table uses a column type or generated column that this adapter cannot transfer safely.",
  transfer_value_unsupported: "The bundle contains an unsupported or invalid typed value. Export it again from an updated server.",
  transfer_value_not_preserved: "The destination cannot preserve a value exactly or accept it under its constraints. No changes were saved; a manual conversion or merge is required.",
  transfer_complex_merge_required: "A complicated merge is required: different IDs share a unique value, or linked records conflict. Resolve these records at the authoring server and export again. No changes were saved.",
  transfer_preview_changed: "Destination data changed after preview. Preview the file again before importing.",
  transfer_requires_associated_tables: "This file omits associated tables. Export the complete group again.",
  transfer_checksum_mismatch: "The bundle checksum does not match. Export the file again.",
  migration_version_mismatch: "Install the same database migrations on both servers before importing.",
  table_definitions_mismatch: "Table definitions differ between servers. Align the schemas before importing.",
};

export default function AdminTableTransfer() {
  const [groups, setGroups] = useState([]), [selected, setSelected] = useState([]);
  const [bundle, setBundle] = useState(null), [preview, setPreview] = useState(null);
  const [replace, setReplace] = useState(false), [busy, setBusy] = useState(false);
  const [error, setError] = useState(""), [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    AdminBackend.table_transfer("groups").then((data) => { if (active) setGroups(data.groups); })
      .catch((e) => { if (active) setError(errors[e.code] || e.message); });
    return () => { active = false; };
  }, []);
  const run = async (fn) => {
    setBusy(true); setError(""); setMessage("");
    try { await fn(); } catch (e) { setError(errors[e.code] || e.message); }
    finally { setBusy(false); }
  };
  const exportBundle = () => run(async () => {
    const tables = groups.filter((_, i) => selected.includes(i)).flatMap((g) => g.tables);
    const data = await AdminBackend.table_transfer("export", { tables });
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = `fracto-tables-${new Date().toISOString().slice(0, 10)}.json`;
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const readFile = (event) => {
    const file = event.target.files?.[0];
    setBundle(null); setPreview(null); setReplace(false);
    if (!file) return;
    run(async () => {
      if (file.size > LIMIT) throw new Error("Bundle exceeds the 32 MiB import limit.");
      const data = JSON.parse(await file.text());
      const result = await AdminBackend.table_transfer("import", { bundle: data });
      setBundle(data); setPreview(result);
    });
  };
  return <section aria-label="Table export and import" style={{ borderTop: "1px solid #ccc", marginTop: "1rem", paddingTop: "1rem" }}>
    <h2>Table export and import</h2>
    <p>Export authored data from this server, then import the file on each destination server. Related tables travel together. Records match by primary ID (including composite IDs); destination-only records are kept.</p>
    <p>Use one authoring server per group. Independently assigned numeric IDs may refer to different records and require a manual merge. Bundles contain database rows; asset files must be distributed separately.</p>
    <fieldset disabled={busy}>
      <legend>Tables to export</legend>
      {groups.map((group, i) => <label key={group.name} style={{ display: "block" }}>
        <input type="checkbox" checked={selected.includes(i)} onChange={(e) => setSelected(e.target.checked ? [...selected, i] : selected.filter((n) => n !== i))} /> {group.name}
      </label>)}
      <button type="button" disabled={!selected.length} onClick={exportBundle}>Export selected tables</button>
    </fieldset>
    <p><label>Import bundle <input type="file" accept=".json,application/json" disabled={busy} onChange={readFile} /></label></p>
    {preview && <div>
      {preview.warnings?.length > 0 && <ul aria-label="Import compatibility notes">{preview.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}
      <table><caption>Import preview</caption><thead><tr><th>Table</th><th>New</th><th>Changed</th><th>Unchanged</th></tr></thead>
        <tbody>{preview.summary.map((t) => <tr key={t.name}><td>{t.name}</td><td>{t.inserted}</td><td>{t.updated}</td><td>{t.unchanged}</td></tr>)}</tbody></table>
      {preview.conflict_count > 0 && <>
        <p>{preview.conflict_count} existing records differ. Check that these IDs identify the same records before replacing them.</p>
        <ul>{preview.conflicts.map((c, i) => <li key={i}>{c.table} ID {c.id}: {c.columns.join(", ")}</li>)}</ul>
        {preview.conflict_count > preview.conflicts.length && <p>Showing the first {preview.conflicts.length} changed records.</p>}
        <label><input type="checkbox" checked={replace} disabled={busy} onChange={(e) => setReplace(e.target.checked)} /> Replace changed records with the authored version</label>
      </>}
      <p><button type="button" disabled={busy || (preview.conflict_count > 0 && !replace)} onClick={() => run(async () => {
        const result = await AdminBackend.table_transfer("import", { bundle, apply: true, expected: preview.expected, replace_changed: replace });
        if (result.applied) { setMessage("Import completed. Destination-only records were preserved."); setPreview(null); setBundle(null); }
      })}>Import reviewed bundle</button></p>
    </div>}
    {busy && <p role="status">Checking table data…</p>}
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
  </section>;
}
