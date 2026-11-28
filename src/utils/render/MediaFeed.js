import {
  validate_media_feed,
  validate_media_feed_key,
} from "@fracto/sdk/FractoMediaFeed.js";
import { uses_same_origin_proxy_for_port } from "../service_ports_mode.js";

// Read-only media feeds from the asset service (`/media-runtime`). A feed lists
// the current media of a catalog folder, so it changes as media are added.
export function media_feed_url(
  key,
  location = window.location,
  base = import.meta.env.BASE_URL,
) {
  validate_media_feed_key(key);
  const prefix = uses_same_origin_proxy_for_port(location.port)
    ? "/api/asset/media-runtime/"
    : `${base}api/media-runtime/`;
  return new URL(`${prefix}feeds/${key}`, location.origin).href;
}

/** Feed items as CRT playlist entries: `{ id, type, source, zoom_out? }`. */
export async function load_media_feed(url, signal, request = fetch) {
  const response = await request(url, {
    cache: "no-cache",
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(30000)])
      : AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error("media_feed_unavailable");
  const feed = validate_media_feed(await response.json());
  return feed.items
    .filter((item) => item.type === "image" || item.type === "video")
    .map((item) => ({
      id: item.id,
      type: item.type,
      source: new URL(item.file, url + "/").href,
      ...item.hints,
    }));
}

/** Changes only when the feed's membership or file contents change. */
export const media_playlist_signature = (playlist) =>
  playlist.map((item) => item.source).join("\n");
