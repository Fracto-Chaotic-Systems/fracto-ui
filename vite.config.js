import { server_configuration_plugin } from "./scripts/server_configuration_plugin.js";
import { telemetry_plugin } from "./scripts/telemetry_plugin.js";
import { defineConfig } from "vite";
import plugin from "@vitejs/plugin-react";
import process from "node:process";
import { knowledge_bundle_plugin } from "./scripts/knowledge_bundle_plugin.js";
import { environment_catalog_plugin } from "./scripts/environment_catalog_plugin.js";
const FRACTO_UI_PORT = Number(
  process.env.VITE_FRACTO_UI_PORT || process.env.FRACTO_UI_PORT || 3006,
);

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    telemetry_plugin(),
    plugin(),
    server_configuration_plugin(),
    knowledge_bundle_plugin(),
    environment_catalog_plugin(),
  ],
  // The development container runs Vite as the `node` user while dependency
  // volumes are populated from root-owned image layers. Keep the optimizer
  // cache writable in development; production builds retain the default cache
  // location inside node_modules.
  cacheDir:
    process.env.FRACTO_WATCH === "true"
      ? "/tmp/fracto-vite-cache"
      : "node_modules/.vite",
  // Scan the application entry; previews load on demand and generated reports are not app entries.
  optimizeDeps: { entries: ["index.html"] },
  resolve: {
    // Ensure tree-library dependencies resolve to the application React
    // instance rather than creating a second optimized React copy.
    dedupe: ["react", "react-dom"],
  },
  server: {
    port: FRACTO_UI_PORT,
    host: true,
  },
  define: {
    "process.env": {}, // this provides an empty object for process.env references
    // You might need to add a full polyfill if the library uses more than just process.env
  },
});
