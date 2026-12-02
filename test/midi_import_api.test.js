import assert from "node:assert/strict";
import test from "node:test";
import { import_midi_file } from "../src/pages/games/InventoryMidiImportApi.js";

test("each MIDI file is posted raw with its name and target folder", async () => {
  const file = new File([new Uint8Array([77, 84, 104, 100])], "My Song.mid");
  const calls = [];
  const result = await import_midi_file(
    file,
    "songs/new",
    async (url, options) => {
      calls.push([url, options.method, options.body, options.headers]);
      return Response.json({ id: "my-song", duplicate: false });
    },
    "/",
  );
  assert.deepEqual(result, { id: "my-song", duplicate: false });
  assert.equal(
    calls[0][0],
    "/api/asset/environment-catalog/midi/import?file_name=My+Song.mid&folder_path=songs%2Fnew",
  );
  assert.equal(calls[0][1], "POST");
  assert.equal(calls[0][2], file);
});

test("known server errors are reported by code; others as a generic failure", async () => {
  const file = new File(["x"], "bad.mid");
  const fail = (status, body) => async () => Response.json(body, { status });
  await assert.rejects(
    import_midi_file(file, "", fail(400, { error: "invalid_midi" }), "/"),
    /^Error: invalid_midi$/,
  );
  await assert.rejects(
    import_midi_file(
      file,
      "",
      fail(503, { error: "catalog_unavailable" }),
      "/",
    ),
    /midi_import_failed/,
  );
});
