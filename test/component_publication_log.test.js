import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import {
  component_publication_log_url,
  load_current_publication,
} from "../src/utils/render/ComponentRuntimePackage.js";

const log = () => ({
  schema_version: 1,
  key: "grass-strip",
  component_id: randomUUID(),
  entries: [
    {
      release: "b".repeat(64),
      source_revision: 20,
      source_document_sha256: "c".repeat(64),
      previous_release: "a".repeat(64),
      published_at: "2026-11-28T17:00:00.000Z",
      message: "Darker shadows",
      variants: [],
    },
    {
      release: "a".repeat(64),
      source_revision: 17,
      source_document_sha256: "d".repeat(64),
      previous_release: null,
      published_at: "2026-11-25T17:00:00.000Z",
      message: "First release",
      variants: [],
    },
  ],
});

test("play reads the latest publish decision and its sibling manifest", async () => {
  const location = new URL("http://localhost:3106/play");
  const url = component_publication_log_url("grass-strip", location, "/");
  assert.equal(
    url,
    "http://localhost:3106/api/component-runtime/grass-strip/publications.json",
  );
  const requests = [];
  const result = await load_current_publication(url, null, async (u, o) => {
    requests.push([u, o.cache]);
    return Response.json(log());
  });
  assert.deepEqual(requests, [[url, "no-cache"]]);
  assert.equal(result.entry.message, "Darker shadows");
  assert.equal(
    result.manifest_url,
    `http://localhost:3106/api/component-runtime/grass-strip/${"b".repeat(64)}/manifest.json`,
  );
  assert.throws(() => component_publication_log_url("../x", location, "/"));
});

test("a broken or missing log fails instead of guessing a release", async () => {
  const broken = log();
  broken.entries[0].previous_release = null;
  await assert.rejects(
    load_current_publication("http://x/p.json", null, async () =>
      Response.json(broken),
    ),
    /invalid_component_publication/,
  );
  await assert.rejects(
    load_current_publication("http://x/p.json", null, async () =>
      new Response("", { status: 404 }),
    ),
    /runtime_release_unavailable/,
  );
});
