// Expression records in the asset service's catalog (via the UI proxy).
const EXPRESSION_ERRORS = new Set([
  "invalid_expression",
  "file_conflict",
  "import_busy",
  "invalid_folder",
]);
const catalog = (base) => `${base}api/asset/environment-catalog`;

async function send(request, url, init) {
  const response = await request(url, {
    credentials: "include",
    signal: AbortSignal.timeout(30000),
    ...init,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(
      EXPRESSION_ERRORS.has(body.error) ? body.error : "expression_failed",
    );
  return body;
}
const json = (method, body) => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/** Creates an expression (a variant when `parent_id` is set): `{ id, duplicate }`. */
export const create_expression = (
  { name, expression, folder_path = "", parent_id = null },
  request = fetch,
  base = import.meta.env.BASE_URL,
) =>
  send(
    request,
    `${catalog(base)}/expressions`,
    json("POST", {
      name,
      expression,
      folder_path,
      ...(parent_id ? { parent_id } : {}),
    }),
  );

/** The record's current revision (needed for edits). */
export const expression_revision = async (
  id,
  request = fetch,
  base = import.meta.env.BASE_URL,
) =>
  (
    await send(request, `${catalog(base)}/${encodeURIComponent(id)}`, {
      method: "GET",
      cache: "no-store",
    })
  ).revision;

/** Replaces the expression's weights, checked against `revision`. */
export const update_expression = (
  id,
  revision,
  expression,
  request = fetch,
  base = import.meta.env.BASE_URL,
) =>
  send(
    request,
    `${catalog(base)}/${encodeURIComponent(id)}/expression`,
    json("PATCH", { revision, expression }),
  );

/** Uploads a PNG `blob` as the expression's thumbnail. */
export const set_expression_thumbnail = (
  id,
  revision,
  blob,
  request = fetch,
  base = import.meta.env.BASE_URL,
) =>
  send(
    request,
    `${catalog(base)}/${encodeURIComponent(id)}/expression/thumbnail?${new URLSearchParams({ revision })}`,
    { method: "POST", headers: { "Content-Type": "image/png" }, body: blob },
  );
