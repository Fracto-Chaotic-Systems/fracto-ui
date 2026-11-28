import assert from "node:assert/strict";
import test from "node:test";
import {
  load_media_feed,
  media_feed_url,
  media_playlist_signature,
} from "../src/utils/render/MediaFeed.js";

const item = (id, type, format, hints = {}) => ({
  id,
  name: id,
  type,
  format,
  sha256: id.length.toString(16).padStart(64, "a"),
  width: 4,
  height: 3,
  duration_s: type === "video" ? 10 : null,
  file: `files/${id}/${id.length.toString(16).padStart(64, "a")}.${format}`,
  hints,
});

test("the TV feed URL uses the UI proxy on direct ports", () => {
  assert.equal(
    media_feed_url("tv-screens", new URL("http://localhost:3106/play"), "/"),
    "http://localhost:3106/api/media-runtime/feeds/tv-screens",
  );
  assert.throws(() => media_feed_url("../x", new URL("http://localhost:3106/"), "/"));
});

test("feed items become playlist entries with absolute file URLs and hints", async () => {
  const url = "http://localhost:3106/api/media-runtime/feeds/tv-screens";
  const feed = {
    schema_version: 1,
    feed: "tv-screens",
    folder: "tv screens",
    items: [
      item("screen-a", "image", "jpg", { zoom_out: { x: 0.4, y: 0.2, width: 0.25 } }),
      item("screen-bb", "video", "mp4"),
      item("screen-ccc", "audio", "mp3"),
    ],
  };
  const requests = [];
  const playlist = await load_media_feed(url, null, async (u, o) => {
    requests.push([u, o.cache]);
    return Response.json(feed);
  });
  assert.deepEqual(requests, [[url, "no-cache"]]);
  assert.deepEqual(
    playlist.map((p) => [p.id, p.type, p.source.slice(url.length), p.zoom_out ?? null]),
    [
      ["screen-a", "image", `/${feed.items[0].file}`, { x: 0.4, y: 0.2, width: 0.25 }],
      ["screen-bb", "video", `/${feed.items[1].file}`, null],
    ],
    "audio is not shown on the TV",
  );
  assert.equal(
    media_playlist_signature(playlist),
    media_playlist_signature(structuredClone(playlist)),
  );
  await assert.rejects(
    load_media_feed(url, null, async () => new Response("", { status: 503 })),
    /media_feed_unavailable/,
  );
});
