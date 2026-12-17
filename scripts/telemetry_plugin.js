import { start_service_telemetry } from "@fracto/sdk/utils/TelemetryRuntime.js";
import { telemetry_middleware } from "@fracto/sdk/utils/TelemetryHttp.js";
export function telemetry_plugin({
  start = start_service_telemetry,
  middleware = telemetry_middleware,
} = {}) {
  let runtime, closing, httpStopped;
  const begin = () => {
    if (!closing) runtime ||= start("fracto-ui");
  };
  const close = () => (closing ||= runtime?.close() || Promise.resolve());
  return {
    name: "fracto-server-telemetry",
    apply: "serve",
    configureServer(server) {
      // Vite prepares the next generation before closing the old server. Starting
      // here would borrow the old singleton, which is then closed underneath us.
      if (server.httpServer?.listening) begin();
      else server.httpServer?.once("listening", begin);
      server.middlewares.use((req, res, next) => {
        begin();
        middleware(req, res, next);
      });
      if (server.httpServer)
        httpStopped = new Promise((resolve) => {
          server.httpServer.once("close", () => resolve(close()));
        });
    },
    // Await the durable close before Vite starts listening on the next generation.
    closeBundle: () => (runtime && httpStopped ? httpStopped : close()),
  };
}
