import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { transformSync } from "esbuild";
import { build_terrain_tile } from "@fracto/sdk/terrain/Mesh.js";
import {
  encode_terrain_mesh,
  decode_terrain_mesh,
} from "@fracto/sdk/terrain/Cache.js";
import {
  decode_preview_mesh,
  preview_positions,
  paint_preview_tile,
} from "../src/pages/tiles/MeshTilePreviewData.js";
import MeshPreviewQueue from "../src/pages/tiles/MeshPreviewQueue.js";
import FractoCanvasBuffer from "@fracto/sdk/FractoCanvasBuffer.js";

test("browser preview decodes the stored mesh, preserves standard palette samples and applies scope/25 relief", async () => {
  const source = Array.from({ length: 256 }, (_, x) =>
    Array.from({ length: 256 }, (_, y) => [x % 7, 100 + y]),
  );
  const mesh = build_terrain_tile(source);
  const { compressed } = encode_terrain_mesh(mesh, {
    short_code: "00",
    bounds: { left: -2, right: -1, top: 2, bottom: 1 },
  });
  const decoded = await decode_preview_mesh(compressed);
  assert.deepEqual(
    decoded.positions,
    decode_terrain_mesh(compressed).positions,
  );
  const normal = preview_positions(decoded, 2.5),
    flat = preview_positions(decoded, 2.5, 0);
  assert.equal(normal.positions[0], -0.5);
  assert.equal(normal.positions.at(-1), 0.5);
  assert.ok(Math.abs(normal.positions[1] - mesh.positions[1] * 0.1) < 1e-8);
  assert.equal(normal.maximum_height, mesh.maximum_height * 0.1);
  assert.equal(flat.positions[1], 0);
  assert.deepEqual(
    decoded.positions,
    mesh.positions,
    "height adjustment must not mutate cached geometry",
  );
  const calls = [],
    expected = [];
  const context = (calls) => ({
    clearRect() {},
    fillRect(...args) {
      calls.push([this.fillStyle, ...args]);
    },
  });
  paint_preview_tile(decoded, {
    width: 256,
    height: 256,
    getContext: () => context(calls),
  });
  FractoCanvasBuffer.buffer_to_canvas(source, context(expected));
  assert.deepEqual(
    calls,
    expected,
    "source canvas and texture must use the standard palette renderer",
  );
  await assert.rejects(decode_preview_mesh(new Uint8Array([1, 2, 3])));
});

function harness() {
  const requests = [],
    installs = [],
    paints = [],
    disposed = [];
  class Component {
    setState(change, callback) {
      this.state = { ...this.state, ...change };
      callback?.();
    }
  }
  const source = readFileSync(
    new URL("../src/pages/tiles/MeshTilePreview.jsx", import.meta.url),
    "utf8",
  )
    .replace(/^import[\s\S]*?;\r?\n/gm, "")
    .replace("export default class", "class");
  class Scene {
    clear_mesh() {}
    draw() {}
    install(...args) {
      installs.push(args);
    }
    dispose() {
      disposed.push(true);
    }
  }
  const canvas = () => ({
    width: 256,
    height: 256,
    getContext: () => ({ clearRect() {}, drawImage() {} }),
  });
  const sandbox = {
    Component,
    React: { createRef: () => ({ current: canvas() }) },
    PropTypes: { string: {}, number: { isRequired: true } },
    styled: { div: () => "preview" },
    MeshTilePreviewScene: Scene,
    TILE_RENDER_WIDTH_PX: 300,
    AbortController,
    setTimeout,
    clearTimeout,
    document: { createElement: canvas },
    FractoCanvasBuffer: { buffer_to_canvas: (tile) => paints.push(tile) },
    paint_preview_tile: (...args) => paints.push(args),
    decode_preview_mesh: async (value) => value,
    TilesBackend: {
      mesh_file: (code, options) =>
        new Promise((resolve, reject) =>
          requests.push({ code, options, resolve, reject }),
        ),
    },
  };
  vm.runInNewContext(
    transformSync(source + "\nglobalThis.Preview = MeshTilePreview", {
      loader: "jsx",
    }).code,
    sandbox,
  );
  const component = new sandbox.Preview();
  component.props = { short_code: null, scope: 2.5 };
  component.componentDidMount();
  return { component, requests, installs, paints, disposed };
}

test("live source paints once and pairs with worker geometry without a mesh download", () => {
  const { component, requests, paints, installs } = harness();
  const frame = { tile: [[1]], metadata: { short_code: "010" } };
  const update = (next) => {
    const previous = component.props;
    component.props = { ...previous, frame: next };
    component.componentDidUpdate(previous);
  };
  update(frame);
  assert.deepEqual(paints, [frame.tile]);
  assert.equal(installs.length, 0);
  const geometry = { metadata: frame.metadata };
  update({ ...frame, geometry });
  assert.equal(installs[0][0], geometry);
  assert.equal(paints.length, 1);
  update({ ...frame, tile: [[2]], metadata: { short_code: "011" } });
  assert.equal(component.data, null);
  assert.equal(component.state.displayed, "011");
  assert.equal(requests.length, 0);
  component.componentWillUnmount();
});

test("windowed previews keep the previous tile until the next texture is painted", () => {
  const { component, paints } = harness();
  const draws = [];
  component.source.current.getContext = () => ({
    clearRect() { draws.push("clear"); },
    drawImage(texture) {
      assert.equal(texture, paints.at(-1)?.[1]);
      draws.push(paints.at(-1)[0].metadata.short_code);
    },
  });
  const update = (frame) => {
    const previous = component.props;
    component.props = { ...previous, frame };
    component.componentDidUpdate(previous);
  };
  const first = { short_code: "010", window_sha256: "a" };
  const second = { short_code: "011", window_sha256: "b" };
  const ready = (frame) => ({
    ...frame,
    geometry: { metadata: frame.metadata, tones: [1] },
  });
  const a = { tile: [[1]], metadata: first };
  const b = { tile: [[2]], metadata: second };
  update(a);
  assert.deepEqual(draws, []);
  update(ready(a));
  update(b);
  assert.equal(component.state.displayed, "010");
  assert.equal(component.data.metadata, first);
  assert.deepEqual(draws, ["clear", "010"]);
  update(ready(b));
  assert.deepEqual(draws, ["clear", "010", "clear", "011"]);
  assert.equal(component.state.displayed, "011");
  component.componentWillUnmount();
});

test("preview cancels superseded tiles, keeps both canvases synchronized and disposes on unmount", async () => {
  const h = harness();
  assert.equal(h.requests.length, 0);
  h.component.props.short_code = "00";
  const first = h.component.load();
  h.component.props.short_code = "01";
  const second = h.component.load();
  assert.equal(h.requests[0].options.signal.aborted, true);
  h.requests[1].resolve({ metadata: { short_code: "01" } });
  await second;
  h.requests[0].resolve({ metadata: { short_code: "00" } });
  await first;
  assert.equal(h.component.state.displayed, "01");
  assert.equal(h.paints.length, 1);
  assert.equal(h.installs.length, 1);
  h.component.change_height({ target: { value: "0.5" } });
  assert.equal(h.installs.at(-1)[3], 0.5);
  const pending = h.component.load();
  h.component.componentWillUnmount();
  assert.equal(h.requests[2].options.signal.aborted, true);
  h.requests[2].resolve({ metadata: { short_code: "01" } });
  await pending;
  assert.equal(h.installs.length, 2);
  assert.equal(h.disposed.length, 1);
});

test("preview failures leave batch operation independent and recover with the next published mesh", async () => {
  const h = harness();
  h.component.props.short_code = "00";
  const failed = h.component.load();
  h.requests[0].reject(new Error("HTTP 404"));
  await failed;
  assert.equal(h.component.state.status, "preview_failed");
  h.component.props.short_code = "01";
  const next = h.component.load();
  h.requests[1].resolve({ metadata: { short_code: "01" } });
  await next;
  assert.equal(h.component.state.status, null);
  h.component.componentWillUnmount();
});
test("a burst shows every complete pair in order and waits for the previous commit", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  t.mock.method(performance, "now", () => Date.now());
  const h = harness(),
    shown = [];
  let committed;
  const queue = new MeshPreviewQueue((frame, done) => {
    const prev = h.component.props;
    h.component.props = { ...prev, frame };
    h.component.componentDidUpdate(prev);
    shown.push(h.component.state.displayed);
    committed = done;
  }, undefined, (draw) => draw());
  const push = (short_code) => {
    const metadata = { short_code, window_sha256: short_code };
    queue.push(metadata, { geometry: { metadata, tones: [1] } });
  };
  const codes = ["010", "011", "012", "013", "020", "021"];
  codes.forEach(push);
  t.mock.timers.tick(8000);
  assert.deepEqual(shown, ["010"]);
  for (const code of codes) {
    assert.equal(shown.at(-1), code);
    assert.equal(h.installs.at(-1)[0], h.paints.at(-1)[0]);
    assert.equal(h.installs.at(-1)[1], h.paints.at(-1)[1]);
    committed();
    t.mock.timers.tick(2600);
  }
  assert.deepEqual(shown, codes);
  t.mock.timers.tick(5000);
  push("022");
  assert.equal(shown.at(-1), "022");
  queue.reset();
  h.component.componentWillUnmount();
});

// Plays builds against a clock. `cycle` lists the ms from one build to the next.
async function spool(t, cycle, { length = 240000, minimum, expect } = {}) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  t.mock.method(performance, "now", () => Date.now());
  const shown = [], begin = Date.now();
  const q = new MeshPreviewQueue(({ metadata, spool }, done) => {
    shown.push({ at: Date.now() - begin, code: metadata.short_code, spool });
    setTimeout(done, 40);
  }, async (geometry) => geometry, (draw) => draw());
  if (minimum) q.minimum = minimum;
  if (expect) q.expect(expect);
  let made = 0, next = 0;
  for (let ms = 0; ms < length; ms += 20) {
    while (next <= ms) {
      next += cycle[made % cycle.length];
      q.push({ short_code: made++ }, { geometry: {}, compressed: {} });
    }
    t.mock.timers.tick(20);
    await Promise.resolve();
  }
  q.reset();
  t.mock.timers.reset();
  const later = shown.filter((s) => s.at > length / 2);
  return { made, shown, later, stays: later.slice(1).map((s, i) => s.at - later[i].at) };
}
const burst = (tiles, build, wait) => [...Array(tiles - 1).fill(build), wait];

test("bursts are dealt out evenly until the next one, every tile in order", async (t) => {
  const { made, shown, later, stays } = await spool(t, burst(10, 90, 20000));
  assert.ok(Math.max(...stays) < 3000, "no long hold: " + Math.max(...stays));
  assert.ok(Math.min(...stays) >= 1000);
  assert.ok(later.every((s) => s.spool.tiles === 1));
  assert.deepEqual(shown.map((s) => s.code), shown.map((_, i) => i));
  assert.ok(made - shown.length <= 14);
  assert.ok(Math.max(...later.map((s) => s.spool.behind)) < 32000);
});

test("production faster than the eye is shown in part, evenly and without falling behind", async (t) => {
  const { later, stays } = await spool(t, burst(24, 90, 5000));
  assert.ok(stays.every((ms) => ms >= 1000 && ms < 1300));
  assert.ok(Math.max(...later.map((s) => s.spool.behind)) < 12000);
  const steps = later.slice(1).map((s, i) => s.code - later[i].code);
  assert.ok(Math.min(...steps) >= 1 && Math.max(...steps) <= 6, String(steps));
  assert.ok(later.at(-1).spool.tiles > 2);
});

test("the shortest view is adjustable, and steady production is followed as it is", async (t) => {
  const slow = await spool(t, [600], { minimum: 3000 });
  assert.ok(slow.stays.every((ms) => ms >= 3000 && ms < 3200));
  const steady = await spool(t, [2500]);
  assert.ok(steady.stays.every((ms) => ms > 2300 && ms < 2700), String(steady.stays));
});

test("before a rate is measured the spool uses the one it was given", async (t) => {
  const { shown } = await spool(t, burst(20, 90, 60000), { length: 20000, expect: 1500 });
  assert.ok(shown.slice(2).every((s, i) => s.at - shown[i + 1].at <= 1700));
  assert.ok(shown.length <= 16);
});

test("a hidden tab keeps a bounded number of tiles and returns to recent ones", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  t.mock.method(performance, "now", () => Date.now());
  const frames = [], shown = [];
  const q = new MeshPreviewQueue(({ metadata }, done) => { shown.push(metadata.short_code); done(); },
    async (geometry) => geometry, (draw) => frames.push(draw));
  for (let i = 0; i < 2000; i++) {
    q.push({ short_code: i }, { geometry: {}, compressed: {} });
    t.mock.timers.tick(200);
    assert.ok(q.pending.length <= 240);
  }
  frames.shift()();
  await Promise.resolve();
  assert.ok(shown[0] >= 1690, String(shown[0]));
  q.reset();
});

test("producer returns before painting and stop cancels scheduled frames", () => {
  const frames = [], shown = [];
  const q = new MeshPreviewQueue(({ metadata }) => shown.push(metadata.short_code),
    undefined, (draw) => frames.push(draw));
  q.push({ short_code: 1 }, { geometry: {} });
  assert.deepEqual(shown, []);
  q.reset();
  q.push({ short_code: 2 }, { geometry: {} });
  frames.shift()();
  assert.deepEqual(shown, []);
  frames.shift()();
  assert.deepEqual(shown, [2]);
});

test("long bursts use compressed results, and stop cancels stale decodes", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const shown = [];
  let resolve;
  const q = new MeshPreviewQueue(
    ({ metadata }, done) => {
      shown.push(metadata.short_code);
      done();
    },
    (bytes) =>
      new Promise((r) => {
        assert.equal(bytes, 9);
        resolve = r;
      }),
    (draw) => draw(),
  );
  for (let i = 0; i < 15; i++)
    q.push({ short_code: i }, { geometry: {}, compressed: i });
  assert.equal(q.pending[8].geometry, undefined);
  assert.equal(q.pending[0].geometry !== undefined, true);
  for (let i = 0; i < 12 && shown.length < 9; i++) t.mock.timers.tick(2600);
  assert.equal(shown.length, 9);
  t.mock.timers.tick(2000);
  q.reset();
  q.push({ short_code: 99 }, { geometry: {} });
  resolve({});
  await Promise.resolve();
  t.mock.timers.tick(10000);
  assert.deepEqual(shown, [0, 1, 2, 3, 4, 5, 6, 7, 8, 99]);
  q.reset();
});

test("invalid window geometry leaves the last complete pair in place", () => {
  const h = harness();
  const metadata = { short_code: "010", window_sha256: "a" };
  const good = { metadata, geometry: { metadata, tones: [1] } };
  h.component.props.frame = good;
  h.component.showFrame();
  h.component.props.frame = {
    ...good,
    metadata: { ...metadata, short_code: "011" },
  };
  h.component.showFrame();
  assert.equal(h.component.data, good.geometry);
  assert.equal(h.component.state.displayed, "010");
  assert.equal(h.component.state.status, "preview_failed");
  assert.equal(h.installs.length, 1);
  assert.equal(h.paints.length, 1);
  h.component.componentWillUnmount();
});

test("a queued v3 preview can recover the original 2D tones and 3D geometry from the upload", async () => {
  const { create_window_reader_v3 } =
    await import("@fracto/sdk/terrain/Window.js");
  const { build_browser_mesh } =
    await import("@fracto/sdk/terrain/BrowserMesh.js");
  const { window_source_json } =
    await import("@fracto/sdk/terrain/WindowWork.js");
  const read = create_window_reader_v3({
    source_generation: "test",
    retain_json: true,
    has: (code) => code === "010",
    read_tile: () =>
      Array.from({ length: 256 }, (_, x) => Array(256).fill([1, x + 2])),
  });
  const w = await read("010");
  const data = await build_browser_mesh(
    JSON.parse(window_source_json(w)),
    w.metadata,
    { preview: true },
  );
  let displayed;
  const queue = new MeshPreviewQueue((frame) => {
    displayed = frame;
  });
  queue.pending.push({ metadata: w.metadata, compressed: data.compressed });
  await queue.next();
  assert.equal(
    displayed.geometry.metadata.window_sha256,
    w.metadata.window_sha256,
  );
  assert.deepEqual(displayed.geometry.tones, data.geometry.tones);
  assert.deepEqual(displayed.geometry.positions, data.geometry.positions);
  queue.reset();
});
