import test from "node:test";
import assert from "node:assert/strict";
import { create_crt_playlist } from "../src/pages/games/CrtScreenPlaylist.js";

const media = [
  { type: "image", source: "/screens/a.jpg" },
  { type: "video", source: "/screens/b.mp4" },
  { type: "image", source: "/screens/c.jpg" },
];

test("a feed zoom_out hint gives an image a slow face-to-full-image reveal", () => {
  const playlist = create_crt_playlist(
    [
      {
        id: "screen-are-we-not-mad",
        type: "image",
        source: "/files/a.jpg",
        zoom_out: { x: 0.4, y: 0.2, width: 0.25 },
      },
    ],
    { random: () => 0 },
  );
  playlist.advance(3);
  const layer = playlist.content.layers[0];
  assert.deepEqual(layer.zoom_out, { x: 0.4, y: 0.2, width: 0.25 });
  assert.equal(layer.pan_duration, 18);
  playlist.advance(15);
  assert.equal(playlist.content.layers[0], layer);
  assert.equal(layer.id, undefined, "layers carry only display fields");
  const plain = create_crt_playlist([{ type: "image", source: "/files/b.jpg" }], {
    random: () => 0,
  });
  plain.advance(3);
  assert.equal(plain.content.layers[0].zoom_out, undefined);
  assert.equal(plain.content.layers[0].pan_duration, 9);
});

test("playlist covers every file, avoids boundary repeats, and inserts face interludes", () => {
  let seed = 13;
  const playlist = create_crt_playlist(media, {
    random: () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    },
  });
  const selected = [],
    durations = [];
  assert.equal(playlist.content.layers[0].type, "face");
  for (let i = 0; i < 12; i++) {
    assert.equal(playlist.content.layers[0].type, "face");
    const next = playlist.advance(playlist.remaining + 0.000001);
    const item = next.layers[0];
    selected.push(item.source);
    durations.push(playlist.remaining);
    assert.equal(item.fit, "contain");
    assert.equal(item.loop, true);
    if (item.type === "video")
      assert.ok(playlist.remaining >= 7.999 && playlist.remaining <= 14);
    else {
      assert.ok(playlist.remaining >= 8.999 && playlist.remaining <= 17);
      assert.ok(Math.abs(item.pan_duration - playlist.remaining) < 0.00001);
    }
    playlist.advance(playlist.remaining + 0.000001);
  }
  for (let i = 0; i < selected.length; i += media.length)
    assert.equal(
      new Set(selected.slice(i, i + media.length)).size,
      media.length,
    );
  for (let i = 1; i < selected.length; i++)
    assert.notEqual(selected[i], selected[i - 1]);
  assert.ok(new Set(durations.map((value) => value.toFixed(3))).size > 3);
});

test("playlist holds its current frame under reduced motion and tolerates empty/duplicate catalogs", () => {
  const empty = create_crt_playlist([]);
  assert.equal(empty.advance(60).layers[0].type, "face");
  const playlist = create_crt_playlist(
    [media[0], media[0], { type: "static" }],
    { random: () => 0 },
  );
  const content = playlist.content,
    remaining = playlist.remaining;
  assert.equal(playlist.advance(60, false), content);
  assert.equal(playlist.remaining, remaining);
  playlist.advance(remaining + 0.001);
  assert.equal(playlist.content.layers[0].source, media[0].source);
  playlist.advance(playlist.remaining + 0.001);
  playlist.advance(playlist.remaining + 0.001);
  assert.equal(playlist.content.layers[0].source, media[0].source);
});
