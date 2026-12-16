import path from "node:path";
import { createRequire } from "node:module";

const installation = path.resolve(import.meta.dirname, "..");
export function check_test_dependencies({ directory = installation } = {}) {
  const require = createRequire(path.join(directory, "package.json"));
  const failures = [];
  for (const dependency of ["react", "react-dom/server", "esbuild",
    "@fracto/sdk/terrain/LevelAssignment.js", "@fracto/sdk/utils/ServerConfiguration.js",
    "@fracto/sdk/utils/ConfigurationRuntime.js"]) {
    try { require.resolve(dependency); }
    catch { failures.push("Missing UI test dependency: " + dependency); }
  }
  if (!failures.some(message => message.endsWith(": esbuild"))) {
    try { require("esbuild").transformSync("const view = <div />;", { loader: "jsx" }); }
    catch { failures.push("esbuild cannot execute its compiler for " + process.platform + "/" + process.arch); }
  }
  return failures;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const failures = check_test_dependencies();
  if (failures.length) {
    console.error(failures.join("\n"));
    console.error("From the Fracto root, install UI test dependencies on this machine:\n  npm ci --prefix servers/fracto-ui --include=dev");
    console.error("Install on the target OS; copied node_modules may contain a compiler for a different platform.");
    console.error("If SDK entries are missing, update the root/SDK checkout as well as fracto-ui.");
    process.exitCode = 1;
  } else console.log("UI test dependencies and esbuild compiler verified (" + process.platform + "/" + process.arch + ").");
}
