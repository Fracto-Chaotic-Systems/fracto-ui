import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { check_test_dependencies } from "../scripts/check_test_dependencies.js";

test("the installed UI dependencies include a working JSX compiler", () => {
  assert.deepEqual(check_test_dependencies(), []);
});

test("an uninstalled checkout reports missing dependencies without starting the compiler", t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "fracto-ui-test-dependencies-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  fs.writeFileSync(path.join(directory, "package.json"), '{"type":"module"}');
  const failures = check_test_dependencies({ directory });
  for (const dependency of ["react", "react-dom/server", "esbuild"])
    assert.ok(failures.includes("Missing UI test dependency: " + dependency));
  assert.ok(failures.some(message => message.includes("@fracto/sdk")));
  assert.ok(!failures.some(message => message.includes("cannot execute")));
});
