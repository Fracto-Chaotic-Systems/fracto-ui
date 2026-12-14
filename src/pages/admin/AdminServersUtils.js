/** Normalizes a saved Fracto main-server base URL. */
export const normalize_server_url = (value) => {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value.trim());
    if (
      !["http:", "https:"].includes(url.protocol) ||
      !url.hostname ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
};

/** Returns the valid, normalized URLs from a browser-local address book. */
export const normalize_server_urls = (address_book) => {
  if (!Array.isArray(address_book?.urls)) return [];
  return [
    ...new Set(address_book.urls.map(normalize_server_url).filter(Boolean)),
  ];
};

/** Recognize the current host across ports and its live aliases across names. */
export function is_current_server(
  url,
  local,
  remote,
  hostname = globalThis.location?.hostname,
) {
  const normalized = normalize_server_url(url);
  if (!normalized) return false;
  const host = (name) => name?.toLowerCase().replace(/\.$/, "");
  if (host(new URL(normalized).hostname) === host(hostname)) return true;
  const id = local?.startup_id;
  return typeof id === "string" && !!id.trim() && id === remote?.startup_id;
}

/** Adds one valid URL while retaining the URL-only AppSettings data contract. */
export const merge_server_url = (
  address_book,
  candidate,
  local,
  remote,
  hostname,
) => {
  const normalized_url = normalize_server_url(candidate);
  if (!normalized_url) {
    return { accepted: false, address_book };
  }
  if (is_current_server(normalized_url, local, remote, hostname)) {
    return { accepted: false, self: true, address_book };
  }
  const urls = normalize_server_urls(address_book);
  if (!urls.includes(normalized_url)) urls.push(normalized_url);
  return { accepted: true, address_book: { urls } };
};

/** Only broken connections and saved self-entries can be removed. */
export const can_delete_server = (urls, url, connection, local) =>
  urls.includes(url) &&
  (is_current_server(url, local, connection?.health) ||
    (Boolean(connection?.error) && !connection.health));

export function remove_server_definition(
  address_book,
  url,
  connection,
  confirm,
  local,
) {
  const urls = normalize_server_urls(address_book);
  if (!can_delete_server(urls, url, connection, local) || !confirm(url))
    return null;
  return { urls: urls.filter((entry) => entry !== url) };
}

/** Clears only transient entry-form state, retaining the saved URL history. */
export const clear_server_url_entry_state = (state) => ({
  ...state,
  adding_server: false,
  server_url_draft: "",
  url_error: null,
});

/** Accepts only the supported public Fracto health response contract. */
export const is_health_contract_v1 = (health) =>
  health?.contract_version === 1 &&
  health.services !== null &&
  typeof health.services === "object" &&
  !Array.isArray(health.services);

/** Uses the live name when available and safely falls back to the URL host. */
export const get_remote_server_name = (health, server_url) => {
  if (typeof health?.server_name === "string" && health.server_name.trim()) {
    return health.server_name.trim();
  }
  try {
    return new URL(server_url).hostname;
  } catch {
    return "";
  }
};
