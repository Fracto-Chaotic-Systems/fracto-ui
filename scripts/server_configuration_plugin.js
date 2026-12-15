import { redact_configuration } from "@fracto/sdk/utils/ServerConfiguration.js";
import { register_configuration_inventory } from "@fracto/sdk/utils/ConfigurationRuntime.js";

/** Only Vite's resolved browser environment, already redacted, is exported. */
export function server_configuration_plugin() {
  let values = {};
  return {
    name: "fracto-server-configuration",
    configResolved(config) {
      values = redact_configuration(config.env);
      register_configuration_inventory(() => values);
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "server-configuration-build.json", source: JSON.stringify({ protocol: 1, values }) });
    },
  };
}
