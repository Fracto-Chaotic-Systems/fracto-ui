import fs from "node:fs";
import { start_service_telemetry } from "@fracto/sdk/utils/TelemetryRuntime.js";
import { telemetry_middleware } from "@fracto/sdk/utils/TelemetryHttp.js";
import { register_configuration_inventory } from "@fracto/sdk/utils/ConfigurationRuntime.js";
import path from "node:path";
import process from "node:process";

import express from "express";
import { create_environment_catalog_proxy } from "./environment_catalog_proxy.js";
import { create_component_documents_proxy } from "./component_documents_proxy.js";
import { create_component_planner_proxy } from "./component_planner_proxy.js";
import { create_component_runtime_proxy } from "./component_runtime_proxy.js";
import { create_component_publications_proxy } from "./component_publications_proxy.js";
import { create_media_runtime_proxy } from "./media_runtime_proxy.js";

const FRACTO_UI_PORT = Number(process.env.FRACTO_UI_PORT || 3006);

const dist_directory = path.join(import.meta.dirname, "..", "dist");
const index_file = path.join(dist_directory, "index.html");
const configuration_file = path.join(dist_directory, "server-configuration-build.json");
if (fs.existsSync(configuration_file)) {
  const build = JSON.parse(fs.readFileSync(configuration_file, "utf8"));
  if (build.protocol !== 1) throw Error("Unsupported built UI configuration inventory");
  register_configuration_inventory(() => build.values);
}

const app = express();
start_service_telemetry("fracto-ui");
app.use(telemetry_middleware);
app.use("/api/component-runtime", create_component_runtime_proxy());
app.use("/api/component-publications", create_component_publications_proxy());
app.use("/api/media-runtime", create_media_runtime_proxy());
app.use("/api/component-construction", create_component_planner_proxy());
app.use("/api/environment-catalog", create_environment_catalog_proxy());
app.use("/api/asset/environment-catalog", create_environment_catalog_proxy());
app.use("/api/component-documents", create_component_documents_proxy());
app.use("/api/data/component-documents", create_component_documents_proxy());

app.use(express.static(dist_directory, { index: false }));
app.get("/", (request, response) => response.sendFile(index_file));
app.use((request, response) => response.sendFile(index_file));

app.listen(FRACTO_UI_PORT, "0.0.0.0", () => {
  console.log(`Fracto UI is running on http://localhost:${FRACTO_UI_PORT}`);
});
