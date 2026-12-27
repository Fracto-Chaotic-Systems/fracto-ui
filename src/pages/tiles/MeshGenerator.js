import {
  WINDOW_WORK_VERSION,
  WINDOW_WORK_VERSION_V3,
} from "@fracto/sdk/terrain/WindowWork.js";
import { stable_json } from "@fracto/sdk/terrain/Identity.js";
import {
  TERRAIN_MESH_PROFILE_V2,
  TERRAIN_MESH_PROFILE_V3,
} from "@fracto/sdk/terrain/Profile.js";

// One opt-in loop per tab. Pausing finishes the current tile. Stopping
// invalidates the run immediately, even during a claim or worker response.
const emptyStats = () => ({ completed: 0, failed: 0, bytes: 0, elapsed: 0 });

export default class MeshGenerator {
  constructor({ request, worker, notify, profile, now = Date.now }) {
    Object.assign(this, { request, worker, notify, profile, now });
    this.stats = emptyStats();
  }
  emit(stage, fields = {}) {
    Object.assign(this.stats, fields);
    this.notify({
      ...this.stats,
      averageBytes: this.stats.completed
        ? this.stats.bytes / this.stats.completed
        : null,
      stage,
      active: !!this.run,
      draining: !!this.run?.draining,
    });
  }
  start(automate = false, version = 2) {
    if (this.run) return;
    if (this.pausedMode !== automate) this.stats = emptyStats();
    this.pausedMode = undefined;
    delete this.stats.sourceFailure;
    const run = (this.run = { automate, version, started: this.now() });
    this.next(run);
  }
  pause() {
    const r = this.run;
    if (!r) return;
    r.draining = true;
    if (r.timer || r.claiming) this.stop("paused");
    else this.emit("draining");
  }
  stop(stage = "stopped") {
    const r = this.run;
    if (!r) return;
    this.pausedMode = ["paused", "sourceStopped"].includes(stage) ? r.automate : undefined;
    this.run = null;
    clearTimeout(r.timer);
    clearInterval(r.renew);
    r.controller?.abort();
    r.cancel?.();
    r.worker?.terminate();
    if (r.token) this.release(r.token);
    this.stats.elapsed += this.now() - r.started;
    this.emit(stage, { current: null });
  }
  release(token) {
    this.request(token + "/release", "POST", AbortSignal.timeout(5000)).catch(
      () => {},
    );
  }
  async call(r, path, method = "POST", body) {
    if (this.run !== r) throw Error("stopped");
    const controller = (r.controller = new AbortController());
    const timer = setTimeout(() => controller.abort(), 90000);
    try {
      return await this.request(
        path,
        method,
        controller.signal,
        body,
        r.version === 3 ? WINDOW_WORK_VERSION_V3 : WINDOW_WORK_VERSION,
      );
    } finally {
      clearTimeout(timer);
    }
  }
  build(r, task, tile) {
    return new Promise((resolve, reject) => {
      const w = (r.worker ??= this.worker());
      const timer = setTimeout(() => reject(Error("timeout")), 120000);
      r.cancel = () => reject(Error("cancelled"));
      w.onmessage = ({ data }) => {
        if (data.id !== task.token) return;
        if (
          data.error ||
          data.source_sha256 !== task.source_sha256 ||
          ([WINDOW_WORK_VERSION, WINDOW_WORK_VERSION_V3].includes(
            task.work_version,
          ) &&
            (data.work_version !== task.work_version ||
              data.window_sha256 !== task.window_sha256 ||
              !/^[a-f0-9]{64}$/.test(data.submitted_sha256))) ||
          !(data.compressed instanceof ArrayBuffer)
        )
          reject(Error("invalid result"));
        else resolve(data);
      };
      w.onerror = () => reject(Error("worker"));
      try {
        w.postMessage({
          id: task.token,
          tile,
          metadata: task.metadata,
          preview: true,
        });
      } catch (e) {
        clearTimeout(timer);
        reject(e);
      }
      r.buildTimer = timer;
    }).finally(() => {
      clearTimeout(r.buildTimer);
      r.cancel = null;
    });
  }
  async next(r) {
    if (this.run !== r) return;
    r.timer = null;
    let wait = 2500;
    this.emit("claiming");
    try {
      r.claiming = true;
      let task;
      try {
        task = await this.call(r, r.automate ? "automate" : "claim");
      } finally {
        r.claiming = false;
      }
      if (this.run !== r) {
        if (task.token) this.release(task.token);
        return;
      }
      if (task.source_failure) {
        this.stats.sourceFailure = task.source_failure;
        this.stats.failed++;
        this.stop("sourceStopped");
        return;
      }
      if (!task.token) {
        if (task.queued === true) wait = 100;
        this.emit("waiting");
        return;
      }
      r.token = task.token;
      const v3 = task.profile?.version === 3;
      const windowed = v3 || task.profile?.version === 2;
      if (
        (task.profile?.version != null &&
          (![1, 2, 3].includes(task.profile.version) ||
            v3 !== (r.version === 3))) ||
        !this.profile(task.profile) ||
        (windowed
          ? task.work_version !==
              (v3 ? WINDOW_WORK_VERSION_V3 : WINDOW_WORK_VERSION) ||
            stable_json(task.profile) !==
              stable_json(
                v3 ? TERRAIN_MESH_PROFILE_V3 : TERRAIN_MESH_PROFILE_V2,
              ) ||
            !task.window_sha256 ||
            task.window_sha256 !== task.metadata?.window_sha256 ||
            task.source_sha256 !== task.metadata?.source_sha256
          : task.work_version !== undefined && task.work_version !== 1)
      ) {
        this.stop("incompatible");
        return;
      }
      const token = r.token;
      r.renew = setInterval(async () => {
        try {
          await this.request(
            token + "/renew",
            "POST",
            AbortSignal.timeout(12000),
          );
        } catch {
          if (this.run === r && r.token === token) this.stop("expired");
        }
      }, 20000);
      this.emit("loadingSource", {
        current: task.metadata.short_code,
        jobId: task.job_id,
      });
      const tile = await this.call(r, token + "/source", "GET");
      if (this.run !== r) return;
      const start = this.now();
      const frame = {
        tile: windowed ? tile.tiles[task.metadata.short_code] : tile,
        metadata: task.metadata,
      };
      this.emit("building", { frame });
      const {
        compressed: bytes,
        geometry,
        submitted_sha256,
      } = await this.build(r, task, tile);
      if (this.run !== r) return;
      const built = this.now();
      this.emit("uploading", { frame: { ...frame, geometry } });
      let receipt;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          receipt = await this.call(r, token + "/result", "PUT", bytes);
          break;
        } catch (e) {
          if (attempt || e.status < 500 || this.run !== r) throw e;
        }
      }
      if (this.run !== r) return;
      if (
        !receipt?.sha256 ||
        (windowed
          ? receipt.submitted_bytes !== bytes.byteLength ||
            receipt.submitted_sha256 !== submitted_sha256 ||
            receipt.window_sha256 !== task.window_sha256 ||
            !Number.isSafeInteger(receipt.bytes) ||
            receipt.bytes < 1 ||
            !/^[a-f0-9]{64}$/.test(receipt.sha256)
          : receipt.bytes !== bytes.byteLength) ||
        receipt.source_sha256 !== task.source_sha256
      )
        throw Error("receipt");
      r.token = null;
      const completed = this.stats.completed + 1;
      this.emit("savedTile", {
        completed,
        bytes: this.stats.bytes + bytes.byteLength,
        build: built - start,
        upload: this.now() - built,
        rate:
          (completed * 60000) /
          Math.max(1000, this.stats.elapsed + this.now() - r.started),
        preview: task.metadata.short_code,
        scope:
          task.scope || task.metadata.bounds.right - task.metadata.bounds.left,
        current: null,
      });
      wait = 150;
    } catch (e) {
      if (this.run !== r) return;
      if (e.status === 409 && !r.token) {
        this.stop("incompatible");
        return;
      }
      if (e.status === 401 || e.status === 403) {
        this.stop("forbidden");
        return;
      }
      if (e.status === 429) {
        this.emit("busy");
        wait = 5000;
      } else {
        this.stats.failed++;
        r.worker?.terminate();
        r.worker = null;
        this.emit("retry", { current: null });
        wait = 5000;
      }
    } finally {
      if (this.run === r) {
        clearInterval(r.renew);
        if (r.token) this.release(r.token);
        r.token = null;
        if (r.draining) this.stop("paused");
        else r.timer = setTimeout(() => this.next(r), wait);
      }
    }
  }
}
