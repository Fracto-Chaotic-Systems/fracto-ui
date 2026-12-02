// Uploads to the asset service's MIDI import route (via the UI proxy).
const MIDI_ERRORS = new Set([
  "invalid_midi",
  "invalid_midi_name",
  "import_too_large",
  "import_busy",
]);

/** Uploads one MIDI file to the catalog; resolves to `{ id, duplicate }`. */
export async function import_midi_file(
  file,
  folder_path,
  request = fetch,
  base = import.meta.env.BASE_URL,
) {
  const query = new URLSearchParams({ file_name: file.name, folder_path });
  const response = await request(
    `${base}api/asset/environment-catalog/midi/import?${query}`,
    {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "audio/midi" },
      body: file,
      signal: AbortSignal.timeout(120000),
    },
  );
  const body = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(
      MIDI_ERRORS.has(body.error) ? body.error : "midi_import_failed",
    );
  return body;
}
