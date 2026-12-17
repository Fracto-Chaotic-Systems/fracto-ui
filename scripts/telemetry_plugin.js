import { start_service_telemetry } from "@fracto/sdk/utils/TelemetryRuntime.js";
import { telemetry_middleware } from "@fracto/sdk/utils/TelemetryHttp.js";
export function telemetry_plugin() {
  return {
    name: "fracto-server-telemetry",
    apply: "serve",
    configureServer(server) {
      const runtime = start_service_telemetry("fracto-ui");
      server.middlewares.use(telemetry_middleware);
      server.httpServer?.once("close", () => {
        void runtime.close();
      });
    },
  };
}
