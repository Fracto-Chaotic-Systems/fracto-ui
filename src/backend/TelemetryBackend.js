// randomUUID requires a secure context; HTTP LAN administration still has getRandomValues.
function viewer_id() {
  if (globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
export function create_telemetry_backend(
  origin,
  { fetcher = fetch, Socket = WebSocket } = {},
) {
  const base = origin.replace(/\/$/, ""),
    viewerId = viewer_id();
  const sockets = new Set(),
    waiting = new Set();
  let visible = true,
    current;
  const connected = () => current?.readyState === 1;
  return {
    setVisible(value) {
      visible = value;
      if (!value) {
        for (const socket of sockets) socket.closeNow();
        current = null;
        for (const done of waiting) done();
      }
    },
    async get(route, signal) {
      if (!connected())
        await new Promise((resolve, reject) => {
          const done = () => {
            clearTimeout(timer);
            waiting.delete(done);
            signal?.removeEventListener("abort", cancel);
            resolve();
          };
          const cancel = () => {
            clearTimeout(timer);
            waiting.delete(done);
            reject(new DOMException("Telemetry read canceled", "AbortError"));
          };
          // A bounded diagnostic HTTP read can report disabled/access/slot errors; it cannot activate capture.
          const timer = setTimeout(done, 5000);
          waiting.add(done);
          signal?.addEventListener("abort", cancel, { once: true });
          if (signal?.aborted || !visible) cancel();
        });
      if (!visible)
        throw new DOMException("Telemetry read canceled", "AbortError");
      const r = await fetcher(`${base}/api/telemetry/v1/${route}`, {
        credentials: "include",
        signal,
        ...(connected()
          ? { headers: { "X-Fracto-Telemetry-Viewer": viewerId } }
          : {}),
      });
      if (!r.ok)
        throw Object.assign(Error(`Telemetry HTTP ${r.status}`), {
          status: r.status,
        });
      return r.json();
    },
    socket(traceId) {
      const url = new URL(`${base}/ws/telemetry`);
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      url.searchParams.set("viewerId", viewerId);
      if (traceId) url.searchParams.set("traceId", traceId);
      const socket = new Socket(url.href),
        nativeClose = socket.close.bind(socket);
      let timer;
      // Disabled endpoints can leave an unhandled upgrade pending. Bound the handshake
      // so the ordinary HTTP diagnostic can report disabled/access/slot status.
      const opening = setTimeout(() => {
        if (socket.readyState !== 1) socket.closeNow(true);
      }, 5000);
      socket.closeNow = (notifyPending = false) => {
        // Failed/pending upgrades may never dispatch a native close event. Deliver
        // the consumer's close callback once so its HTTP status probe can run.
        const notify =
          notifyPending && socket.readyState !== 1 ? socket.onclose : null;
        if (notify) socket.onclose = null;
        clearTimeout(opening);
        clearTimeout(timer);
        nativeClose();
        sockets.delete(socket);
        notify?.call(socket);
      };
      socket.close = () => {
        if (!visible) socket.closeNow();
        else timer = setTimeout(() => socket.closeNow(true), 250);
      };
      sockets.add(socket);
      socket.addEventListener("open", () => {
        clearTimeout(opening);
        if (!visible) return socket.closeNow();
        current = socket;
        for (const old of sockets) if (old !== socket) old.closeNow();
        for (const done of waiting) done();
      });
      socket.addEventListener("close", () => {
        clearTimeout(opening);
        sockets.delete(socket);
        if (current === socket) current = null;
      });
      return socket;
    },
  };
}
