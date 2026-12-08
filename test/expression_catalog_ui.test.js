import test from "node:test";
import assert from "node:assert/strict";
import { validate_expression } from "@fracto/sdk/FractoExpressionCatalog.js";
import {
  default_character,
  expression_draft,
  remember_character,
} from "../src/pages/games/InventoryExpressionDraft.js";
import {
  create_expression,
  expression_revision,
  set_expression_thumbnail,
  update_expression,
} from "../src/pages/games/InventoryExpressionApi.js";

test("drafts are valid catalog expressions", () => {
  const draft = expression_draft("smile", {
    mouthSmileRight: 0.123456,
    mouthSmileLeft: 0.5,
    jawOpen: 0,
  });
  assert.deepEqual(draft.weights, { mouthSmileLeft: 0.5, mouthSmileRight: 0.1235 });
  assert.equal(validate_expression(draft), draft);
  assert.equal(expression_draft("smile", {}).family, "neutral");
  assert.equal(expression_draft("neutral", { jawOpen: 0.3 }).family, "other");
  validate_expression(expression_draft("neutral", {}));
});

test("the preview character defaults to the last choice, then a concierge", () => {
  const characters = [
    { id: "person", name: "person" },
    { id: "concierge", name: "Concierge" },
  ];
  assert.equal(default_character(characters).id, "concierge");
  remember_character("person");
  assert.equal(default_character(characters).id, "person");
  assert.equal(default_character([]), null);
});

test("API helpers call the catalog routes and map errors", async () => {
  const calls = [];
  const request = (status, body) => async (url, init) => {
    calls.push({ url, init });
    return { ok: status === 200, json: async () => body };
  };
  const expression = expression_draft("smile", { mouthSmileLeft: 0.5 });
  assert.deepEqual(
    await create_expression(
      { name: "Smile", expression, parent_id: "base" },
      request(200, { id: "smile", duplicate: false }),
      "/",
    ),
    { id: "smile", duplicate: false },
  );
  assert.equal(calls[0].url, "/api/asset/environment-catalog/expressions");
  assert.equal(JSON.parse(calls[0].init.body).parent_id, "base");
  assert.equal(
    await expression_revision("smile", request(200, { revision: "r" }), "/"),
    "r",
  );
  await update_expression("smile", "r", expression, request(200, {}), "/");
  assert.equal(calls[2].init.method, "PATCH");
  await set_expression_thumbnail("smile", "r", "blob", request(200, {}), "/");
  assert.equal(
    calls[3].url,
    "/api/asset/environment-catalog/smile/expression/thumbnail?revision=r",
  );
  await assert.rejects(
    update_expression("smile", "r", expression, request(409, { error: "file_conflict" }), "/"),
    /file_conflict/,
  );
  await assert.rejects(
    create_expression({ name: "x", expression }, request(500, { error: "boom" }), "/"),
    /expression_failed/,
  );
});
