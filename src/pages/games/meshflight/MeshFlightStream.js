import { compact_profile } from "../../assets/WindowMeshReader.js";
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
export function watch_flight(api, catalog, refresh, interval) {
  const controller = new AbortController();
  const { signal } = controller;
  const { plan, records } = catalog;
  let revision = catalog.revision;
  let timer;
  async function poll() {
    try {
      const summary = await api.mesh_inventory({ signal, cache: "no-store" });
      if (signal.aborted) return;
      if (!same_inventory_revision({ ...plan, inventory_revision: revision }, summary)) {
        if (plan.profile.version !== 3 || !Number.isSafeInteger(summary.revision) ||
            summary.revision < revision ||
            !same_inventory_revision({ ...plan, inventory_revision: summary.revision }, summary))
          return refresh();
        const next = await flight_catalog(api, signal);
        if (signal.aborted) return;
        if (next.plan.inventory_epoch !== plan.inventory_epoch ||
            next.plan.namespace !== plan.namespace || next.plan.profile.version !== 3 ||
            next.records.size !== records.size ||
            [...records].some(([code, r]) => next.records.get(code)?.sha256 !== r.sha256))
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
  active = new Map();
  failures = new Set();
  staging = [];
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
      upload = () => {},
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
    this.upload = upload;
    this.worker = create_worker();
    this.worker.onerror = on_error;
    this.worker.onmessageerror = on_error;
    this.worker.onmessage = ({ data }) => {
      const task = this.active.get(data.code);
      if (!task || task.id !== data.id) return;
      this.active.delete(data.code);
      if (data.error) this.failures.add(data.code);
      else this.staging.push(data);
      this.dirty = true;
      this.pump();
    };
    const { signal } = this.controller;
    this.ready = flight_catalog(api, signal)
      .then(async (catalog) => {
        if (catalog.plan.profile.version === 2 && api.preview_tones)
          this.tones = await api.preview_tones(catalog, signal);
        if (signal.aborted) return;
        this.catalog = catalog;
        this.stop = watch(
          api,
          catalog,
          () => {
            this.dispose();
            refresh();
          },
          10000,
        );
      })
      .catch((e) => {
        if (!signal.aborted) on_error(e);
      });
  }
  discover(prefixes) {
    const { catalog } = this;
    const { signal } = this.controller;
    for (const prefix of prefixes) {
      if (this.pendingBlocks.size >= 2) break;
      if (this.pendingBlocks.has(prefix) || this.failedBlocks.has(prefix)) continue;
      this.pendingBlocks.add(prefix);
      flight_block(this.api, catalog, prefix, AbortSignal.any([signal, AbortSignal.timeout(20000)]))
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
    while (this.queue.length && this.active.size + this.staging.length < 4) {
      const code = this.queue.shift();
      if (
        this.active.has(code) ||
        this.cache.has(code) ||
        this.failures.has(code) ||
        this.staging.some((s) => s.code === code)
      )
        continue;
      const record = flight_record(this.catalog, code);
      if (!record) continue;
      const task = new AbortController();
      task.id = this.serial = (this.serial ?? 0) + 1;
      this.active.set(code, task);
      this.api
        .mesh_file(code, {
          signal: AbortSignal.any([task.signal, AbortSignal.timeout(20000)]),
          identity: record,
          cache: "no-store",
        })
        .then((bytes) => {
          if (task.signal.aborted) return;
          const tones = this.tones?.get(code)?.slice();
          this.worker.postMessage(
            {
              record,
              bytes,
              id: task.id,
              tones,
            },
            tones ? [bytes, tones.buffer] : [bytes],
          );
        })
        .catch(() => {
          if (task.signal.aborted) return;
          this.active.delete(code);
          this.failures.add(code);
          this.pump();
        });
    }
  }
  settings(options) {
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
    this.dirty = true;
  }
  install({ code, mesh }) {
    const record = flight_record(this.catalog, code);
    let profile;
    try {
      profile = compact_profile(mesh?.metadata?.profile);
    } catch {
      this.failures.add(code);
      return;
    }
    if (
      !record ||
      mesh?.metadata?.namespace !== record.namespace ||
      mesh.metadata.short_code !== code ||
      profile !== record.profile
    ) {
      this.failures.add(code);
      return;
    }
    if (!this.wanted.has(code)) {
      this.dirty = true;
      return;
    }
    const limit = this.catalog.roots.length + 176;
    if (this.cache.size >= limit) {
      for (const [key, tile] of this.cache)
        if (key.length > 3 && !this.wanted.has(key)) {
          this.group.remove(tile.group);
          tile.dispose();
          this.cache.delete(key);
          break;
        }
    }
    const tile = new MeshFlightTerrain({
      edges: this.edges,
      placements: [false, true].map((mirror_y) => ({
        mesh,
        mirror_y,
        stride: flight_stride(code),
      })),
    });
    tile.group.visible = false;
    this.upload(tile.patches[0].object.material.uniforms.colors.value);
    this.cache.set(code, tile);
    this.group.add(tile.group);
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
    for (const [code, task] of this.active)
      if (!this.wanted.has(code)) {
        task.abort();
        this.active.delete(code);
      }
    this.pump();
    for (const tile of this.visible) tile.group.visible = false;
    const visible = new Set();
    for (const { code, mirror_y } of selection.placements) {
      const tile = this.cache.get(code);
      if (!visible.has(tile)) {
        for (const patch of tile.patches) patch.object.visible = false;
        tile.set_detail(use_fine_grid(code.length, this.governor.tier));
        tile.group.visible = true;
        visible.add(tile);
      }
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
  update(state, view, time) {
    if (!this.catalog) return;
    if (!this.visible.length) this.governor.resetTiming();
    else if (this.governor.frame(time)) this.dirty = true;
    if (this.staging.length) this.install(this.staging.shift());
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
    return {
      profileVersion: this.catalog?.plan.profile.version,
      detail: ["base", "near", "full"][this.governor.tier],
      changes: this.governor.changes,
      levels: this.levels || "-",
      loaded: this.cache.size,
      errors: this.failures.size + this.failedBlocks.size,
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
    this.tones = null;
    this.stop?.();
    for (const task of this.active.values()) task.abort();
    this.active.clear();
    this.worker.terminate();
    for (const tile of this.cache.values()) tile.dispose();
    this.cache.clear();
    this.edges.clear();
    this.group.clear();
    this.visible = [];
    this.staging = [];
  }
}
