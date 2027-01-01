// contributors: OpenAI Codex (GPT-6) (flight loading pipeline and diagnostics).
import { mesh_storage } from "./MeshFlightCache.js";
import {
  assemble_layout,
  cull_layout,
  layout_records,
  restore_layout,
  save_layout,
} from "./MeshFlightLayout.js";
import { compact_profile } from "../../assets/WindowMeshReader.js";
import {
  flight_focus,
  flight_layer,
  flight_manifest,
  ordered_route,
  request_focus_plan,
} from "./MeshFlightFocus.js";
import { FlightGovernor, use_fine_grid } from "./MeshFlightGovernor.js";
import { flight_stride, relief_preferences } from "./MeshFlightRelief.js";
import * as THREE from "three";
import { same_inventory_revision } from "@fracto/sdk/terrain/Revision.js";
import MeshFlightTerrain from "./MeshFlightTerrain.js";
import {
  flight_block,
  flight_catalog,
  flight_record,
  horizon_peak,
  select_flight,
} from "./MeshFlightSelection.js";

// Higher-level work advances the store revision continuously. Recheck the
// small flight plans on change, retaining GPU resources for identical files.
export function watch_flight(api, catalog, refresh, interval, validate) {
  const controller = new AbortController();
  const { signal } = controller;
  const { plan, records } = catalog;
  let revision = catalog.revision;
  let timer;
  async function poll() {
    try {
      const summary = await api.mesh_inventory({ signal, cache: "no-store" });
      if (signal.aborted) return;
      if (
        !same_inventory_revision(
          { ...plan, inventory_revision: revision },
          summary,
        )
      ) {
        if (
          plan.profile.version !== 3 ||
          !Number.isSafeInteger(summary.revision) ||
          summary.revision < revision ||
          !same_inventory_revision(
            { ...plan, inventory_revision: summary.revision },
            summary,
          )
        )
          return refresh();
        const next = await flight_catalog(api, signal);
        if (signal.aborted) return;
        const handled = await validate?.(next);
        if (
          !handled &&
          (next.plan.inventory_epoch !== plan.inventory_epoch ||
            next.plan.namespace !== plan.namespace ||
            next.plan.profile.version !== 3 ||
            next.records.size !== records.size ||
            [...records].some(
              ([code, r]) => next.records.get(code)?.sha256 !== r.sha256,
            ))
        )
          return refresh();
        revision = next.revision;
      }
    } catch {
      // Keep the last complete terrain through temporary service outages.
    }
    if (!signal.aborted) timer = setTimeout(poll, interval);
  }
  timer = setTimeout(poll, interval);
  return () => {
    clearTimeout(timer);
    controller.abort();
  };
}

// One decoded file feeds both hemisphere placements. Only completed GPU
// resources participate in selection, so a failed child leaves its parent intact.
export class FlightStream {
  group = new THREE.Group();
  governor = new FlightGovernor();
  edges = new Map();
  cache = new Map();
  prefetched = new Map();
  active = new Map();
  failures = new Set();
  cacheHits = 0;
  networkReads = 0;
  inflight = 0;
  transferred = 0;
  busyMs = 0;
  staging = [];
  cursor = 0;
  measurements = new Map();
  lastInstall = -Infinity;
  lastStorage = -Infinity;
  measure(name, ms) {
    if (!Number.isFinite(ms)) return;
    const samples = this.measurements.get(name) ?? [];
    samples.push(ms);
    if (samples.length > 32) samples.shift();
    this.measurements.set(name, samples);
  }
  average(name) {
    const samples = this.measurements.get(name);
    return samples && samples.reduce((a, b) => a + b, 0) / samples.length;
  }
  visible = [];
  controller = new AbortController();
  dirty = true;
  last = -Infinity;
  first = null;
  previous = new Set();
  queue = [];
  wanted = new Map();
  mode = "auto";
  pendingBlocks = new Set();
  failedBlocks = new Set();
  side = "beneath";
  peak = 1;
  grey = 100;
  pattern = 100;
  vertical = 1.25;
  constructor(
    api,
    {
      use_storage = "indexedDB" in globalThis,
      worker_count = Math.min(
        4,
        Math.max(
          2,
          Math.floor((globalThis.navigator?.hardwareConcurrency || 4) / 2),
        ),
      ),
      upload = () => {},
      initialView,
      planStore = mesh_storage,
      on_error,
      refresh,
      watch = watch_flight,
      create_worker = () =>
        new Worker(new URL("./MeshFlight.worker.js", import.meta.url), {
          type: "module",
        }),
    },
  ) {
    this.start = performance.now();
    this.api = api;
    this.planStore = planStore;
    this.use_storage = use_storage;
    this.initialView = initialView;
    if (use_storage)
      mesh_storage.empty().then((empty) => {
        if (empty && !this.serial) this.emptyAtStart = true;
      });
    const { signal } = this.controller;
    this.seed = flight_catalog(api, signal);
    this.upload = upload;
    this.workers = Array.from({ length: worker_count }, () => create_worker());
    for (const worker of this.workers) {
      worker.onerror = on_error;
      worker.onmessageerror = on_error;
      worker.onmessage = ({ data }) => {
        const task = this.active.get(data.code);
        if (!task || task.id !== data.id) return;
        if (data.miss) {
          if (task.stage !== "lookup") return;
          task.stage = "waiting";
          this.pump();
          return;
        }
        if (data.hit) this.cacheHits++;
        this.measure("decode", data.decodeMs);
        this.measure("relief", data.reliefMs);
        this.active.delete(data.code);
        data.record = task.record;
        if (data.error) this.failures.add(data.code);
        else if (this.wanted.get(data.code) === Infinity) this.install(data);
        else this.staging.push(data);
        this.dirty = true;
        this.pump();
      };
    }
    this.ready = this.seed
      .then(async (catalog) => {
        if (signal.aborted) return;
        this.world = catalog;
        if (!this.fixed) {
          this.catalog = catalog;
          if (!this.focusTask) this.focus();
        }
        this.stop = watch(
          api,
          catalog,
          () => {
            this.dispose();
            refresh();
          },
          10000,
          async (next) => {
            if (!this.fixed) return false;
            if (this.validating) throw Error("Flight validation pending");
            this.world = next;
            this.seed = Promise.resolve(next);
            await this.validate_fixed(this.layerTask, this.seed);
            if (this.validationFailed)
              throw Error("Retry on the next inventory check");
            return true;
          },
        );
      })
      .catch((e) => {
        if (!signal.aborted && !this.fixed) on_error(e);
      });
  }
  focus() {
    this.focusTask?.abort();
    this.layerTask?.abort();
    this.focusTask = null;
    this.fixed = this.destination && flight_manifest(this.destination);
    this.cachedStart = false;
    this.pendingValidation = false;
    this.validating = false;
    this.validationFailed = false;
    this.replacing = new Set();
    this.fixedTiles = [];
    this.routeSettled = false;
    this.validatedAt = undefined;
    this.catalog = this.world;
    this.focusFailed = false;
    this.layerFailed = false;
    const { destination } = this;
    if (this.catalog) {
      this.catalog.focus = null;
      this.catalog.layers = new Map();
      this.catalog.route = [];
    }
    this.prefetched.clear();
    this.coldQueue = null;
    this.dirty = true;
    // Release slots occupied by old, often distant roots on a teleport.
    for (const task of this.active.values()) task.abort();
    this.active.clear();
    this.queue = [];
    this.staging = [];
    this.failures.clear();
    if (!destination) {
      this.last = -Infinity;
      return;
    }
    const task = new AbortController();
    this.focusTask = task;
    this.layerTask = task;
    const signal = AbortSignal.any([
      task.signal,
      this.controller.signal,
      AbortSignal.timeout(60000),
    ]);
    const plan = this.catalog
      ? null
      : request_focus_plan(this.api, destination, signal);
    if (this.fixed) {
      this.begin_fixed(task, signal, plan);
      return;
    }
    Promise.all([this.seed, plan])
      .then(([catalog, early]) => {
        signal.throwIfAborted();
        return flight_focus(this.api, catalog, destination, signal, early);
      })
      .then((records) => {
        if (signal.aborted) return;
        const { catalog } = this;
        catalog.focus = records;
        catalog.route = ordered_route(destination, records);
        this.routeStart = performance.now();
        this.routeInitial = catalog.route.filter((code) =>
          this.cache.has(code),
        ).length;
      })
      .catch(() => {
        if (!task.signal.aborted) this.focusFailed = true;
      })
      .finally(() => {
        if (this.focusTask === task) {
          this.focusTask = null;
          this.last = -Infinity;
          this.dirty = true;
          // Prime the normal priority queue before the next animation frame.
          if (
            !signal.aborted &&
            this.catalog &&
            !this.serial &&
            this.initialView
          ) {
            const view = this.initialView();
            if (view) this.select(view.state, view.size);
          }
        }
      });
  }
  begin_fixed(task, signal, plan) {
    const manifest = this.fixed;
    this.planKey = [
      this.api.flightSource ?? "configured",
      this.destination.code,
    ];
    this.catalog = null;
    this.routeStart = undefined;
    this.routeInitial = 0;
    for (const tile of this.visible) tile.group.visible = false;
    this.visible = [];
    this.levels = "-";
    this.range = null;
    this.first = null;
    this.start = performance.now();
    if (this.use_storage) {
      this.planStore
        .plan(this.planKey)
        .then((value) => {
          if (signal.aborted || this.catalog) return;
          const cached = restore_layout(manifest, value);
          if (!cached) return;
          this.cachedStart = true;
          this.focusFailed = false;
          this.pendingValidation = true;
          this.adopt_fixed(cached);
        })
        .catch(() => {});
    }
    this.validation = this.validate_fixed(task, this.seed, plan, signal);
  }

  async validate_fixed(
    task,
    seed,
    plan = null,
    signal = AbortSignal.any([
      task.signal,
      this.controller.signal,
      AbortSignal.timeout(60000),
    ]),
  ) {
    const manifest = this.fixed,
      destination = this.destination;
    const current = () =>
      !task.signal.aborted && !this.controller.signal.aborted;
    this.validating = true;
    try {
      const [world, early] = await Promise.all([seed, plan]);
      signal.throwIfAborted();
      this.world = world;
      const catalog = {
        ...world,
        focus: new Map(),
        layers: new Map(),
        route: [],
      };
      const publish = () => {
        if (
          !signal.aborted &&
          !this.pendingValidation &&
          (!this.catalog || this.catalog === catalog)
        )
          this.adopt_fixed(catalog);
      };
      const jobs = manifest.layers.slice(0, -1).map(async (layer) => {
        const records = await flight_layer(
          this.api,
          catalog,
          manifest,
          layer,
          signal,
        );
        if (signal.aborted) return;
        for (const [code, r] of records) catalog.layers.set(code, r);
        if (records.size && catalog.focus.size) publish();
      });
      jobs.push(
        flight_focus(this.api, catalog, destination, signal, early).then(
          (records) => {
            catalog.focus = records;
            catalog.route = ordered_route(destination, records);
            publish();
          },
        ),
      );
      const result = await Promise.allSettled(jobs);
      signal.throwIfAborted();
      if (result.some((r) => r.status === "rejected"))
        throw Error("Incomplete flight plans");
      this.pendingValidation = false;
      this.validationFailed = false;
      this.adopt_fixed(catalog);
      this.validatedAt ??= performance.now();
      if (this.use_storage)
        await this.planStore.plan(this.planKey, save_layout(manifest, catalog));
    } catch {
      if (current()) {
        this.validationFailed = true;
        this.focusFailed = !this.catalog;
      }
    } finally {
      if (current()) {
        this.validating = false;
        if (this.focusTask === task) this.focusTask = null;
        this.pump();
      }
    }
  }

  adopt_fixed(catalog) {
    const records = layout_records(this.fixed, catalog);
    const matches = (code, r) =>
      r &&
      records.get(code)?.sha256 === r.sha256 &&
      records.get(code)?.namespace === r.namespace;
    for (const [code, task] of this.active)
      if (!matches(code, task.record)) {
        task.abort();
        this.active.delete(code);
      }
    this.staging = this.staging.filter((d) => matches(d.code, d.record));
    for (const [code, tile] of this.cache) {
      if (!records.has(code)) {
        this.group.remove(tile.group);
        tile.dispose();
        this.cache.delete(code);
      } else if (!matches(code, tile.record)) {
        this.replacing.add(code);
        this.failures.delete(code);
      } else this.replacing.delete(code);
    }
    this.catalog = catalog;
    this.focusTask = null;
    this.routeStart ??= performance.now();
    this.wanted = new Map([...records.keys()].map((code) => [code, 0]));
    // Keep the precomputed first-view order within each level. A warm
    // background must not get priority over the destination's own tiles.
    this.queue = [...records.keys()].sort((a, b) => b.length - a.length);
    this.dirty = true;
    this.last = -Infinity;
    this.pump();
  }
  discover(prefixes) {
    const { catalog } = this;
    const { signal } = this.controller;
    for (const prefix of prefixes) {
      if (this.pendingBlocks.size >= 2) break;
      if (this.pendingBlocks.has(prefix) || this.failedBlocks.has(prefix))
        continue;
      this.pendingBlocks.add(prefix);
      flight_block(
        this.api,
        catalog,
        prefix,
        AbortSignal.any([signal, AbortSignal.timeout(60000)]),
      )
        .then((records) => {
          if (signal.aborted) return;
          const { blocks } = catalog;
          if (blocks.size >= 256) blocks.delete(blocks.keys().next().value);
          blocks.set(prefix, records);
        })
        .catch(() => {
          if (!signal.aborted) this.failedBlocks.add(prefix);
        })
        .finally(() => {
          this.pendingBlocks.delete(prefix);
          this.dirty = true;
        });
    }
  }
  pump() {
    if (this.focusTask && !this.catalog?.layers?.size) return;
    // Only the first request for each initial code can skip a known miss.
    // A revisit, retry or destination change must consult storage again.
    if (this.emptyAtStart && this.queue.length) {
      this.coldQueue = new Set(this.queue);
      this.emptyAtStart = false;
    }
    // Misses stay in current view order and consume neither a probe nor a
    // download slot. Limit completed and in-progress decodes to bound memory.
    let network = 0,
      pending = this.staging.length;
    for (const task of this.active.values()) {
      if (task.stage === "network") network++;
      else if (task.stage !== "waiting") pending++;
    }
    for (const code of this.queue) {
      let task = this.active.get(code);
      if (task) {
        if (task.stage !== "waiting") continue;
      } else {
        if (
          (this.cache.has(code) && !this.replacing?.has(code)) ||
          this.prefetched.has(code) ||
          this.failures.has(code) ||
          this.staging.some((s) => s.code === code)
        )
          continue;
        const probe =
          this.use_storage &&
          (this.pendingValidation || !this.coldQueue?.has(code));
        if (pending >= 16 || (!probe && network >= 4)) continue;
        const record = flight_record(this.catalog, code);
        if (!record) continue;
        task = new AbortController();
        task.id = this.serial = (this.serial ?? 0) + 1;
        this.active.set(code, task);
        task.record = record;
        if (probe) {
          pending++;
          this.decode(task);
          continue;
        }
        this.coldQueue?.delete(code);
      }
      if (!this.pendingValidation && network < 4 && pending + network < 20) {
        network++;
        this.download(task);
      }
    }
  }
  decode(task, bytes) {
    const { record, id } = task;
    const transfer = bytes ? [bytes] : [];
    task.stage = bytes ? "decode" : "lookup";
    this.workers[this.cursor++ % this.workers.length].postMessage(
      { record, bytes, id, lookup: !bytes, persist: this.use_storage },
      transfer,
    );
  }
  download(task) {
    const { record, signal } = task;
    const code = record.short_code;
    task.stage = "network";
    if (!this.inflight++) this.busySince = performance.now();
    this.networkReads++;
    const started = performance.now();
    this.api
      .mesh_file(code, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
        identity: record,
        cache: "no-store",
      })
      .then((bytes) => {
        if (signal.aborted) return;
        this.measure("network", performance.now() - started);
        this.transferred += bytes.byteLength;
        this.decode(task, bytes);
        this.pump();
      })
      .catch((error) => {
        if (signal.aborted) return;
        // One fresh transfer for a temporary connection failure. Never
        // retry a failed digest or a superseded request this way.
        if (
          this.fixed &&
          !task.retried &&
          (error?.name === "TimeoutError" || error instanceof TypeError)
        ) {
          task.retried = true;
          task.stage = "waiting";
          this.pump();
          return;
        }
        this.active.delete(code);
        this.failures.add(code);
        this.dirty = true;
        this.pump();
      })
      .finally(() => {
        if (!--this.inflight) this.busyMs += performance.now() - this.busySince;
      });
  }
  settings(options) {
    if (this.destination !== options.destination) {
      this.destination = options.destination;
      this.focus();
    }
    const { side, angle, grey, pattern } = relief_preferences(options);
    this.side = side;
    this.peak = horizon_peak(angle);
    this.grey = grey;
    this.pattern = pattern;
    // Include exaggerated relief on either side of the eye in frustum tests.
    const coast = this.peak / 2;
    const vertical = Math.max(
      1.25,
      Math.abs(coast - 1) + (coast * Math.max(grey, pattern)) / 100,
    );
    if (this.mode !== options.mode || this.vertical !== vertical)
      this.dirty = true;
    this.vertical = vertical;
    this.mode = options.mode;
    if (this.budget !== options.budget) {
      this.budget = options.budget;
      this.dirty = true;
      this.last = -Infinity;
    }
    this.apply_relief();
  }
  apply_relief() {
    for (const tile of this.visible)
      tile.set_relief(this.side, this.peak, this.grey, this.pattern);
  }
  retry() {
    this.failures.clear();
    this.failedBlocks.clear();
    if (this.fixed && this.validationFailed) {
      this.seed = flight_catalog(this.api, this.controller.signal);
      this.validation = this.validate_fixed(this.layerTask, this.seed);
    } else if (this.focusFailed || this.layerFailed) this.focus();
    this.dirty = true;
    if (this.fixed) this.pump();
  }
  install({ code, mesh }) {
    const record = flight_record(this.catalog, code);
    let profile;
    try {
      profile = compact_profile(mesh?.metadata?.profile);
    } catch {
      this.failures.add(code);
      this.dirty = true;
      return;
    }
    if (
      !record ||
      mesh?.metadata?.namespace !== record.namespace ||
      mesh.metadata.short_code !== code ||
      profile !== record.profile
    ) {
      this.failures.add(code);
      this.dirty = true;
      return;
    }
    if (!this.wanted.has(code)) {
      this.dirty = true;
      return;
    }
    const limit = this.catalog.roots.length + 176;
    if (this.cache.size + this.prefetched.size >= limit) {
      for (const [key, tile] of this.cache)
        if (key.length > 3 && !this.wanted.has(key)) {
          this.group.remove(tile.group);
          tile.dispose();
          this.cache.delete(key);
          break;
        }
    }
    // Off-screen lookahead has no finite view distance yet. Keep the
    // decoded data ready without building geometry or uploading a texture.
    if (this.wanted.get(code) === Infinity) {
      this.prefetched.set(code, mesh);
      this.dirty = true;
      return;
    }
    const started = performance.now();
    const old = this.cache.get(code);
    if (old) {
      this.group.remove(old.group);
      old.dispose();
      this.replacing?.delete(code);
    }
    const tile = new MeshFlightTerrain({
      edges: this.edges,
      placements: [false, true].map((mirror_y) => ({
        mesh,
        mirror_y,
        stride: flight_stride(code),
      })),
    });
    tile.record = record;
    tile.group.visible = false;
    const prepared = performance.now();
    this.measure("geometry", prepared - started);
    this.upload(tile.patches[0].object.material.uniforms.colors.value);
    this.measure("upload", performance.now() - prepared);
    this.cache.set(code, tile);
    this.group.add(tile.group);
    // Show the first terrain without waiting for the next pose sample.
    if (!this.visible.length) this.last = -Infinity;
    this.dirty = true;
  }
  select(state, view) {
    const selection = select_flight(
      this.catalog,
      this.cache,
      state,
      {
        ...view,
        mode: this.mode,
        budget: this.budget,
        vertical: this.vertical,
        refinement: this.governor.tier === 0 ? 1.5 : 1,
      },
      this.previous,
    );
    this.discover(selection.discover);
    this.previous = selection.split;
    this.wanted = selection.wanted;
    this.queue = selection.queue;
    // Promote in view order, through the same frame budget.
    for (const code of this.queue) {
      if (this.staging.length >= 16) break;
      if (this.prefetched.has(code) && Number.isFinite(this.wanted.get(code))) {
        this.staging.push({ code, mesh: this.prefetched.get(code) });
        this.prefetched.delete(code);
      }
    }
    for (const [code, task] of this.active)
      if (!this.wanted.has(code)) {
        task.abort();
        this.active.delete(code);
      }
    this.pump();
    for (const tile of this.visible) tile.group.visible = false;
    const visible = new Set();
    for (const { code, mirror_y, cutouts } of selection.placements) {
      const tile = this.cache.get(code);
      if (!visible.has(tile)) {
        for (const patch of tile.patches) patch.object.visible = false;
        tile.set_detail(use_fine_grid(code.length, this.governor.tier));
        tile.fixedHoles = undefined;
        tile.group.visible = true;
        visible.add(tile);
      }
      tile.set_cutouts(mirror_y, cutouts);
      tile.patches[Number(mirror_y)].object.visible = true;
    }
    this.visible = [...visible];
    this.apply_relief();
    this.levels = [...new Set(selection.placements.map((p) => p.code.length))]
      .sort((a, b) => a - b)
      .join("/");
    if (this.visible.length) {
      // Keep raw sample diagnostics independent of the fixed coastline.
      const metadata = this.visible.map(
        (tile) => tile.patches[0].mesh.metadata,
      );
      this.range = {
        low: Math.min(...metadata.map((m) => m.minimum_height)),
        high: Math.max(...metadata.map((m) => m.maximum_height)),
      };
    }
  }
  drain(time) {
    const slow =
      !this.fixed && (time - this.lastFrame > 18 || this.governor.tier < 2);
    this.lastFrame = time;
    if (!this.staging.length || (slow && time - this.lastInstall < 50)) return;
    const start = performance.now();
    // One indivisible install always makes progress. Admit another only
    // when recent preparation costs fit the remaining two milliseconds.
    for (
      let i = 0;
      i < (this.fixed ? 8 : slow ? 1 : 3) && this.staging.length;
      i++
    ) {
      if (
        i &&
        performance.now() -
          start +
          (this.average("geometry") ?? 0) +
          (this.average("upload") ?? 0) >
          (this.fixed ? 6 : 2)
      )
        break;
      this.install(this.staging.shift());
      this.lastInstall = time;
    }
    this.pump();
  }
  update(state, view, time) {
    if (!this.catalog) return;
    if (this.fixed) {
      this.drain(time);
      if (this.dirty) {
        for (const tile of this.cache.values()) tile.group.visible = false;
        // Once released, background scenery stays put through retries.
        this.routeSettled ||= this.catalog.route.every(
          (code) => this.cache.has(code) || this.failures.has(code),
        );
        this.fixedTiles = assemble_layout(
          this.fixed,
          this.cache,
          this.budget,
          !this.routeSettled,
        );
        this.dirty = false;
      }
      this.last = time;
      const frame = cull_layout(this.fixedTiles, state, view, this.vertical);
      this.levels = frame.levels;
      this.visible = frame.visible;
      if (this.visible.length) {
        const metadata = this.visible.map(
          (tile) => tile.patches[0].mesh.metadata,
        );
        this.range = {
          low: Math.min(...metadata.map((m) => m.minimum_height)),
          high: Math.max(...metadata.map((m) => m.maximum_height)),
        };
      }
      this.apply_relief();
      for (const tile of this.visible) tile.update(state, view.haze);
      return;
    }
    if (!this.visible.length) this.governor.resetTiming();
    else if (this.governor.frame(time)) this.dirty = true;
    this.drain(time);
    const pose = [
      state.position_re,
      state.position_im,
      state.altitude_world,
      state.heading_deg,
      state.pitch_deg,
      state.roll_deg,
      state.camera_heading_deg,
      state.camera_pitch_deg,
      view.width,
      view.height,
      view.haze,
    ];
    if (
      time - this.last >= 100 &&
      (this.dirty || pose.some((v, i) => v !== this.pose?.[i]))
    ) {
      this.last = time;
      this.pose = pose;
      this.dirty = false;
      this.select(state, view);
    }
    for (const tile of this.visible) tile.update(state, view.haze);
  }
  height_at(re, im) {
    for (const tile of this.visible) {
      const height = tile.height_at(re, im);
      if (height !== null) return height;
    }
    return null;
  }
  stats(state) {
    const now = performance.now();
    const route = this.catalog?.route ?? [];
    const ready = route.filter(
      (code) =>
        this.cache.has(code) ||
        this.prefetched.has(code) ||
        this.staging.some((item) => item.code === code),
    ).length;
    const gained = ready - this.routeInitial;
    const busy = this.busyMs + (this.inflight ? now - this.busySince : 0);
    if (
      this.use_storage &&
      now - this.lastStorage > 5000 &&
      !this.readingStorage
    ) {
      this.lastStorage = now;
      this.readingStorage = true;
      mesh_storage.size().then((bytes) => {
        this.storageBytes = bytes;
        this.readingStorage = false;
      });
    }
    const stages = [...this.active.values()].map((task) => task.stage);
    return {
      profileVersion: this.catalog?.plan.profile.version,
      detail: this.fixed
        ? "fixed"
        : ["base", "near", "full"][this.governor.tier],
      changes: this.governor.changes,
      levels: this.levels || "-",
      loaded: this.cache.size,
      routeTotal: route.length,
      routeReady: ready,
      eta:
        ready === route.length
          ? 0
          : gained > 0 && !route.some((code) => this.failures.has(code))
            ? ((now - this.routeStart) * (route.length - ready)) / gained / 1000
            : null,
      hitRate:
        this.cacheHits + this.networkReads
          ? (100 * this.cacheHits) / (this.cacheHits + this.networkReads)
          : null,
      storageMB: this.storageBytes == null ? null : this.storageBytes / 1e6,
      throughput: busy ? this.transferred / busy : null,
      latency: this.average("network"),
      costs: ["decode", "relief", "geometry", "upload"].map((name) =>
        this.average(name),
      ),
      pending: ["lookup", "waiting", "network", "decode"]
        .map((stage) => stages.filter((s) => s === stage).length)
        .concat(this.staging.length),
      cacheHits: this.cacheHits,
      networkReads: this.networkReads,
      errors:
        this.failures.size +
        this.failedBlocks.size +
        Number(!!this.focusFailed) +
        Number(!!this.layerFailed) +
        Number(!!this.validationFailed && !this.focusFailed),
      layerFailed: !!this.layerFailed,
      gaps: this.catalog ? 32 - this.catalog.roots.length : null,
      first: this.first,
      range: this.range && { ...this.range },
      sample: this.height_at(state.position_re, state.position_im),
    };
  }
  dispose() {
    if (this.controller.signal.aborted) return;
    this.controller.abort();
    this.catalog = null;
    this.stop?.();
    for (const task of this.active.values()) task.abort();
    this.active.clear();
    for (const worker of this.workers) worker.terminate();
    for (const tile of this.cache.values()) tile.dispose();
    this.cache.clear();
    this.prefetched.clear();
    this.edges.clear();
    this.group.clear();
    this.visible = [];
    this.staging = [];
  }
}
