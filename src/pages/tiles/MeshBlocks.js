import {
  BlockSources, BULK_BUILD, BULK_CENTRES, BULK_SOURCES,
  BLOCK_PATH,
  GROUP,
  frame,
  expand,
  unframe,
} from "@fracto/sdk/terrain/BlockFrames.js";
import { cached_sources } from "@fracto/sdk/terrain/WindowWork.js";

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const key = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
const settled = (promise) => promise.catch((error) => ({ error }));
function unwrap(result) {
  if (result?.error) throw result.error;
  return result;
}

// Own the source cursor and receipt cursor separately. A claim covers a
// square. Keep at most two source pages ahead of computation.
export class MeshBlocks {
  constructor(generator, run) {
    this.g = generator;
    this.r = run;
    this.seq = 0;
    this.cursor = 0;
    this.group = [];
    this.bytes = 0;
    this.sending = new Set();
    this.pending = 0;
    this.looks = 0;
    this.credits = 2 * GROUP;
    this.sources = new BlockSources();
    this.controller = new AbortController();
  }
  async send(action, body) {
    const signal = this.controller.signal;
    for (let i = 0; ; i++) {
      try {
        const reply = await this.g.blockRequest(
          BLOCK_PATH + action,
          action === "results" ? "PUT" : "POST",
          AbortSignal.any([signal, AbortSignal.timeout(90000)]),
          body,
        );
        return reply;
      } catch (e) {
        if (
          signal.aborted ||
          i >= 5 ||
          (e.status && e.status < 500 && e.status !== 429)
        )
          throw e;
        await delay(Math.min(2000, 150 * 2 ** i));
      }
    }
  }
  release() {
    clearTimeout(this.timer);
    clearInterval(this.heartbeat);
    this.controller.abort();
    this.reader?.terminate();
    this.reader = null;
    if (this.released) return;
    this.released = true;
    if (this.id)
      this.g
        .blockRequest(
          BLOCK_PATH + "progress",
          "POST",
          AbortSignal.timeout(5000),
          { ...this.id, release: true },
        )
        .catch(() => {});
  }
  async progress() {
    if (this.poll) return this.poll;
    this.poll = this.readProgress().finally(() => {
      this.poll = null;
    });
    return this.poll;
  }
  async readProgress() {
    const q = await this.send("progress", { ...this.id, cursor: this.cursor });
    if (this.g.run !== this.r) return;
    if (q.gap) this.gap = q.gap;
    this.cursor = q.cursor;
    this.credits = q.credits;
    this.pending = q.pending;
    for (const event of q.events) {
      if (event.status === "ready") {
        const stats = this.g.stats;
        stats.completed++;
        stats.bytes += event.bytes;
        stats.rate =
          (stats.completed * 60000) /
          Math.max(1000, stats.elapsed + this.g.now() - this.r.started);
      } else this.g.stats.failed++;
    }
    if (q.events.length)
      this.g.emit("savedTile", { current: this.g.stats.current });
  }
  // First look at stored tiles nobody has read, for the tiles server. A worker
  // of its own, so that a mesh under construction does not wait.
  digests(unseen) {
    return new Promise((resolve, reject) => {
      const worker = (this.reader ??= this.g.worker());
      const id = "digests-" + ++this.looks;
      const { signal } = this.controller;
      const end = (settle, value) => {
        clearTimeout(timer);
        signal.removeEventListener("abort", stop);
        settle(value);
      };
      const stop = () => end(reject, Error("stopped"));
      const timer = setTimeout(() => end(reject, Error("timeout")), 120000);
      signal.addEventListener("abort", stop);
      if (signal.aborted) return stop();
      worker.onmessage = ({ data }) => {
        if (data.id !== id) return;
        if (Array.isArray(data.digests)) end(resolve, data.digests);
        else end(reject, Error("invalid digests"));
      };
      worker.onerror = () => end(reject, Error("worker"));
      const copies = unseen.map(([code, bytes]) => [code, bytes.slice()]);
      worker.postMessage(
        {
          id,
          unseen: copies,
          source_generation: this.source_generation,
        },
        copies.map(([, bytes]) => bytes.buffer),
      );
    });
  }
  async page(cursor, cache) {
    let offset = 0,
      header,
      digests = this.bulk ? [] : undefined;
    const frames = new Map(),
      learned = new Map(),
      start = this.g.now();
    do {
      const bytes = await this.send("sources", {
        ...this.id,
        cursor,
        cache,
        offset,
        digests,
      });
      const packet = unframe(bytes);
      header = packet.header;
      if (header.learn) {
        if (
          header.id !== this.id.id ||
          header.cursor !== cursor ||
          !digests ||
          learned.size + packet.parts.length > 2 * BULK_SOURCES ||
          !packet.parts.length ||
          header.sources.length !== packet.parts.length
        )
          throw Error("bad block sources");
        const unseen = header.sources.map((code, i) => [code, packet.parts[i]]);
        digests = await this.digests(unseen);
        const found = new Map(digests);
        for (const [code, bytes] of unseen)
          learned.set(code, { sha: found.get(code), bytes });
        // The server need not send again what is here already.
        const held = new Map(cache);
        for (const [code, { sha }] of learned) if (sha) held.set(code, sha);
        cache = [...held].slice(-BULK_SOURCES);
        continue;
      }
      digests = this.bulk ? [] : undefined;
      if (
        header.id !== this.id.id ||
        header.cursor !== cursor ||
        header.offset !== offset ||
        header.next !== cursor + 1 ||
        header.sources.length > (this.bulk ? BULK_SOURCES : 64) ||
        (!packet.parts.length && header.sources.length)
      )
        throw Error("bad block cursor");
      for (const part of packet.parts) {
        const [code] = header.sources[offset++];
        if (part.length) frames.set(code, part);
      }
    } while (header.learn || offset < header.sources.length);
    for (const [code, sha] of header.sources)
      if (!frames.has(code) && learned.get(code)?.sha === sha)
        frames.set(code, learned.get(code).bytes);
    this.sources.remember(header, frames);
    return {
      header,
      frames,
      metadata: expand(header),
      source: this.g.now() - start,
    };
  }
  async upload(batch) {
    const sequence = this.seq++;
    const body = frame(
      {
        ...this.id,
        sequence,
        ack: this.ack,
        results: batch.map((x) => x.info),
      },
      batch.map((x) => x.data),
    );
    const start = this.g.now();
    const reply = await this.send("results", body);
    if (this.g.run !== this.r) return;
    if (reply.sequence !== sequence || reply.states.length !== batch.length)
      throw Error("invalid block receipt");
    this.ack = Math.round(this.g.now() - start);
    this.credits = reply.credits;
    for (const status of reply.states) {
      if (status === "accepted" || status === "duplicate")
        this.g.stats.accepted++;
      else this.g.stats.failed++;
    }
    this.g.emit("uploading", { upload: this.ack });
    await this.progress();
  }
  async flush() {
    clearTimeout(this.timer);
    if (!this.group.length) return;
    const batch = this.group;
    this.group = [];
    this.bytes = 0;
    const promise = settled(this.upload(batch)).then((reply) => {
      this.sending.delete(promise);
      if (reply?.error) this.error = reply.error;
    });
    this.sending.add(promise);
  }
  async room() {
    const start = this.g.now();
    while (!this.error && (this.sending.size >= 2 || this.credits < GROUP)) {
      if (this.sending.size) await Promise.race(this.sending);
      else {
        await delay(200);
        await this.progress();
      }
    }
    if (this.error) throw this.error;
    return this.g.now() - start;
  }
  async run() {
    const g = this.g,
      r = this.r;
    const offer = await this.send("claim", {
      request_id: key(),
      build: BULK_BUILD,
    });
    if (!offer?.id) return offer?.legacy ? "legacy" : "waiting";
    const { id, generation } = offer;
    this.id = { id, generation };
    if (g.run !== r) {
      this.release();
      return;
    }
    if (
      !g.profile(offer.profile) ||
      offer.profile.version !== 3 ||
      offer.codes.length > 625
    )
      throw Error("incompatible block");
    const codes = new Set(offer.codes);
    g.stats.accepted ??= 0;
    this.heartbeat = setInterval(
      () =>
        this.progress().catch((e) => {
          this.error = e;
        }),
      Math.max(100, Math.floor(offer.lease_ms / 3)),
    );
    this.bulk = offer.bulk === true;
    this.source_generation = offer.source_generation;
    const hints = () =>
      Array.from(r.cached ?? [], ([c, s]) => [c, s.source_sha256]);
    let index = 0;
    // Chain cursor reads, independently of the worker. Only hint compressed
    // frames we actually hold when reading ahead of the worker's decoded cache.
    const pages = [];
    let tail = Promise.resolve({header: {next: 0, sources: []}, metadata: []});
    const prefetch = () => {
      tail = settled(tail.then(previous => {
        if (!previous || previous.error || previous.header.done ||
            previous.header.gap || r.draining || g.run !== r) return previous?.error ? previous : null;
        index += previous.metadata.length;
        const width = this.bulk ? BULK_CENTRES : 6;
        const cache = this.sources.hints(offer.codes.slice(index, index + width),
          this.bulk ? [] : [...hints(), ...previous.header.sources],
          this.bulk ? BULK_SOURCES : 64);
        return this.page(previous.header.next, cache);
      }));
      pages.push(tail);
    };
    prefetch();
    if (this.bulk) prefetch();
    while (!r.draining && g.run === r) {
      const waiting = g.now();
      const page = unwrap(await pages.shift());
      if (!page || g.run !== r || r.draining) break;
      const idle = g.now() - waiting;
      const { header } = page;
      if (!header.done && !header.gap) prefetch();
      for (const m of page.metadata) {
        if (g.run !== r || r.draining) break;
        if (
          !codes.delete(m.short_code) ||
          m.namespace !== offer.namespace ||
          m.source_generation !== offer.source_generation
        )
          throw Error("wrong centre");
        const start = g.now();
        const known = cached_sources(m, r.cached);
        const need = [
          ...new Set([m, ...m.slots].filter(Boolean).map((x) => x.short_code)),
        ].filter((c) => !known.has(c));
        if (need.some((c) => !page.frames.has(c))) {
          const retry = await this.page(
            header.cursor,
            header.sources.filter(([c]) => page.frames.has(c) || known.has(c)),
          );
          for (const [code, data] of retry.frames) page.frames.set(code, data);
        }
        const block = need.map((c) => [c, page.frames.get(c).slice()]);
        g.emit("loadingSource", { current: m.short_code, jobId: generation });
        const result = await g.build(
          r,
          {
            token: m.short_code,
            metadata: m,
            work_version: 3,
            source_sha256: m.source_sha256,
            window_sha256: m.window_sha256,
            pipeline: true,
          },
          { block },
        );
        if (g.run !== r) return;
        r.cached = new Map(result.cached);
        const build = result.buildMs ?? g.now() - start;
        g.emit("building", {
          frame: { metadata: m, tile: m, geometry: result.geometry },
          build,
          preview: m.short_code,
          scope: offer.scope,
        });
        if (this.bytes + result.compressed.byteLength > GROUP)
          await this.flush();
        const waited = await this.room();
        if (!this.group.length)
          this.timer = setTimeout(() => this.flush(), this.bulk ? 4000 : 2000);
        this.group.push({
          data: result.compressed,
          info: {
            code: m.short_code,
            window: m.window_sha256,
            sha: result.submitted_sha256,
            ...(this.bulk && {
              triangles: result.geometry?.indices.length / 3,
              sourceWait: m === page.metadata[0] ? Math.round(idle) : undefined,
            }),
            timings: [page.source / page.metadata.length, build, waited]
              .map(Math.round)
              .join(","),
          },
        });
        this.bytes += result.compressed.byteLength;
        if (this.group.length >= (this.bulk ? 32 : 16) || this.bytes >= GROUP) await this.flush();
        await this.room();
      }
      if (header.gap) {
        g.stats.sourceFailure = header.gap;
        g.stats.failed++;
        break;
      }
      if (header.done) break;
    }
    if (g.run !== r) return;
    await this.flush();
    await Promise.all(this.sending);
    if (this.poll) await this.poll;
    if (this.error) throw this.error;
    do {
      await this.progress();
      if (this.pending) await delay(250);
    } while (this.pending && g.run === r);
    if (this.gap && !g.stats.sourceFailure) {
      g.stats.sourceFailure = this.gap;
      g.stats.failed++;
    }
    return g.stats.sourceFailure ? "sourceStopped" : "done";
  }
}
