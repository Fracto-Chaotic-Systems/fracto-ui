import { create_http_proxy } from "@fracto/sdk/utils/HttpProxy.js";
import process from "node:process";
// Read-only media feeds and their files (the Game Play TV's screens).
export const create_media_runtime_proxy = () =>
  create_http_proxy({
    origin: () =>
      `http://127.0.0.1:${Number(process.env.FRACTO_ASSET_PORT || 3003)}`,
    prefix: "/media-runtime",
    timeout_ms: 60000,
    error: "media_feed_unavailable",
  });
