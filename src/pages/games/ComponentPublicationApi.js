import {
  validate_publication_entry,
  validate_publication_log,
} from "@fracto/sdk/FractoComponentPublication.js";

const base = () => `${import.meta.env.BASE_URL}api/component-publications`;
const KNOWN = new Set([
  "already_published",
  "variant_no_longer_applies",
  "invalid_publication_message",
  "publication_key_taken",
  "publication_component_changed",
]);

async function request(path, { signal, timeout_ms = 15000, ...options } = {}) {
  const response = await fetch(base() + path, {
    credentials: "include",
    cache: "no-store",
    ...options,
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(timeout_ms)])
      : AbortSignal.timeout(timeout_ms),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok)
    throw Object.assign(
      new Error(KNOWN.has(body.error) ? body.error : "publish_error"),
      { detail: typeof body.detail === "string" ? body.detail : null },
    );
  return body;
}

/** The component's publication log (newest first), or null if never published. */
export async function load_component_publications(component_id, signal) {
  const { log } = await request(
    `?component_id=${encodeURIComponent(component_id)}`,
    { signal },
  );
  return log === null ? null : validate_publication_log(log);
}

/** Publish the saved component for play with the user's decision message. */
export async function publish_component_for_play(component_id, message) {
  // Packaging and the lossless compression step can take about a minute.
  const result = await request("", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ component_id, message }),
    timeout_ms: 300000,
  });
  return { ...result, entry: validate_publication_entry(result.entry) };
}
