import { MeshBlocks } from "./MeshBlocks.js";
import {
  cached_sources,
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
  constructor({
    request,
    blockRequest,
    worker,
    notify,
    onPreview,
    profile,
    now = Date.now,
  }) {
    this.blockRequest = blockRequest;
    this.onPreview = onPreview;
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
  start(automate = false, version = 2, blocks = false) {
    if (this.run) return;
    if (this.pausedMode !== automate) this.stats = emptyStats();
    this.pausedMode = undefined;
    delete this.stats.sourceFailure;
    const run = (this.run = { automate, version, started: this.now() });
    if (blocks && automate && version === 3 && this.blockRequest)
      this.nextBlock(run);
    else this.next(run);
  }
  pause() {
    const r = this.run;
    if (!r) return;
    r.draining = true;
    if (r.upload && (r.timer || r.claiming)) {
      clearTimeout(r.timer);
      r.controller?.abort();
      this.finishPause(r);
    } else if (r.timer || r.claiming) this.stop("paused");
    else this.emit("draining");
  }
  async finishPause(r) {
    await r.upload;
    if (this.run === r) this.stop("paused");
  }
  stop(stage = "stopped") {
    const r = this.run;
    if (!r) return;
    this.pausedMode = ["paused", "sourceStopped"].includes(stage)
      ? r.automate
      : undefined;
    this.run = null;
    r.block?.release();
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
        w.postMessage(
          {
            id: task.token,
            tile,
            metadata: task.metadata,
            preview: true,
            pipeline: task.pipeline === true,
          },
          tile.block?.map(([, bytes]) => bytes.buffer) ?? [],
        );
      } catch (e) {
        clearTimeout(timer);
        reject(e);
      }
      r.buildTimer = timer;
    })
      .then((data) => {
        if (this.run === r && task.metadata.window_sha256 && data.geometry)
          this.onPreview?.(task.metadata, data);
        return data;
      })
      .finally(() => {
        clearTimeout(r.buildTimer);
        r.cancel = null;
      });
  }
  async nextBlock(r) {
    if (this.run !== r) return;
    const block = (r.block = new MeshBlocks(this, r));
    let result;
    try {
      this.emit("claiming");
      result = await block.run();
    } catch (e) {
      if (this.run !== r) return;
      if (e.status === 403 || e.status === 401) {
        this.stop("forbidden");
        return;
      }
      if (e.status === 404) result = "legacy";
      else {
        this.stats.failed++;
        this.emit("retry", { current: null });
        r.worker?.terminate();
        r.worker = null;
        r.cached = null;
      }
    } finally {
      block.release();
      r.block = null;
    }
    if (this.run !== r) return;
    if (result === "sourceStopped" || r.draining) {
      this.stop(result === "sourceStopped" ? result : "paused");
      return;
    }
    if (result === "legacy") {
      this.next(r);
      return;
    }
    if (result === "waiting") this.emit("waiting", { current: null });
    r.timer = setTimeout(
      () => {
        r.timer = null;
        this.nextBlock(r);
      },
      result === "done" ? 0 : result === "waiting" ? 1000 : 2000,
    );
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
      if (this.run !== r || r.draining) {
        if (task.token) this.release(task.token);
        return;
      }
      if (task.source_failure) {
        if (r.upload) await r.upload;
        if (this.run !== r) return;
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
      const omit = task.pipeline
        ? [...cached_sources(task.metadata, r.cached).keys()]
        : [];
      const query = omit.length ? "?omit=" + omit.join(",") : "";
      const sourceStarted = this.now();
      const tile = await this.call(r, token + "/source" + query, "GET");
      if (this.run !== r) return;
      const start = this.now();
      const frame = {
        // Window previews draw from geometry. Use the metadata as a fresh
        // frame identity when the centre is already in the worker.
        tile: windowed
          ? (tile.tiles[task.metadata.short_code] ?? task.metadata)
          : tile,
        metadata: task.metadata,
      };
      this.emit("building", { frame });
      const {
        cached,
        buildMs,
        compressed: bytes,
        geometry,
        submitted_sha256,
      } = await this.build(r, task, tile);
      if (this.run !== r) return;
      const built = this.now();
      this.emit("uploading", { frame: { ...frame, geometry } });
      const waiting = this.now();
      if (r.upload) await r.upload;
      if (this.run !== r) return;
      // Include the previous acknowledgement on this PUT. Waiting for
      // it is distinct from transferring this result and awaiting its receipt.
      const sending = this.now();
      const build =
        Number.isFinite(buildMs) && buildMs >= 0 ? buildMs : built - start;
      const timings = [start - sourceStarted, build, sending - waiting];
      if (r.ack?.level === task.metadata.short_code.length)
        timings.push(r.ack.ms);
      r.ack = null;
      const upload = async () => {
        let receipt;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            receipt = task.pipeline
              ? await this.request(
                  token + "/result",
                  "PUT",
                  AbortSignal.timeout(90000),
                  bytes,
                  task.work_version,
                  timings,
                )
              : await this.call(r, token + "/result", "PUT", bytes);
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
        if (r.token === token) r.token = null;
        if (task.pipeline)
          r.ack = {
            level: task.metadata.short_code.length,
            ms: this.now() - sending,
          };
        const completed = this.stats.completed + 1;
        this.emit("savedTile", {
          completed,
          bytes: this.stats.bytes + bytes.byteLength,
          build,
          upload: this.now() - built,
          rate:
            (completed * 60000) /
            Math.max(1000, this.stats.elapsed + this.now() - r.started),
          preview: task.metadata.short_code,
          scope:
            task.scope ||
            task.metadata.bounds.right - task.metadata.bounds.left,
          ...(r.token ? {} : { current: null }),
        });
      };
      if (task.pipeline) {
        r.cached = new Map(cached);
        r.token = null;
        // Only one unacknowledged PUT per tab. A second build can run while
        // the server verifies the first, then waits here before submitting.
        const pending = upload()
          .catch((error) => {
            this.release(token);
            if (this.run !== r) return;
            this.stats.failed++;
            if ([401, 403].includes(error.status)) this.stop("forbidden");
            else this.emit("retry");
          })
          .finally(() => {
            if (r.upload === pending) r.upload = null;
          });
        r.upload = pending;
        wait = 0;
      } else {
        await upload();
        wait = 150;
      }
    } catch (e) {
      if (this.run !== r) return;
      if (r.draining && e.name === "AbortError") return;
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
        r.cached = null;
        this.emit("retry", { current: null });
        wait = 5000;
      }
    } finally {
      if (this.run === r) {
        clearInterval(r.renew);
        if (r.token) this.release(r.token);
        r.token = null;
        if (r.draining) await this.finishPause(r);
        else r.timer = setTimeout(() => this.next(r), wait);
      }
    }
  }
}
