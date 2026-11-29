import { ORIGINAL_INSTRUMENT } from "@fracto/sdk/music/MidiInstruments.js";

const PERCUSSION = 9;
const ROUTE = /^track:(\d+):channel:(\d+)$/;

/**
 * Instrument choices in the player as per-channel GM programs to write into
 * the working copy. Only channels whose chosen program differs from the
 * file's are included. A channel whose tracks have different choices is a
 * conflict (programs are per channel in MIDI).
 */
export function instrument_programs(song, assignments, registry) {
  const wanted = new Map();
  for (const [route, selection] of Object.entries(assignments ?? {})) {
    const match = ROUTE.exec(route);
    if (!match || selection === ORIGINAL_INSTRUMENT) continue;
    const channel = Number(match[2]);
    const program = registry?.providers?.[selection]?.programs?.[0];
    if (channel === PERCUSSION || !Number.isInteger(program)) continue;
    if (!wanted.has(channel)) wanted.set(channel, new Set());
    wanted.get(channel).add(program);
  }
  const current = new Map();
  for (const note of song?.notes ?? []) {
    if (!current.has(note.channel)) current.set(note.channel, new Set());
    current.get(note.channel).add(note.program ?? 0);
  }
  const programs = {},
    conflicts = [];
  for (const [channel, set] of [...wanted].sort((a, b) => a[0] - b[0])) {
    if (set.size > 1) {
      conflicts.push(channel);
      continue;
    }
    const [program] = set;
    const existing = current.get(channel);
    if (!existing || existing.size !== 1 || !existing.has(program))
      programs[channel] = program;
  }
  return { programs, conflicts };
}

const KNOWN = new Set(["file_conflict", "invalid_midi_edit"]);
async function request(
  path,
  options = {},
  fetcher = fetch,
  base = import.meta.env.BASE_URL,
) {
  const response = await fetcher(`${base}api/environment-catalog/${path}`, {
    credentials: "include",
    cache: "no-store",
    signal: AbortSignal.timeout(60000),
    ...options,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(KNOWN.has(body.error) ? body.error : "midi_edit_failed");
  return body;
}
async function revised(asset_id, action, body, fetcher, base) {
  const id = encodeURIComponent(asset_id);
  const { revision } = await request(id, {}, fetcher, base);
  return request(
    `${id}/midi/${action}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ revision, ...body }),
    },
    fetcher,
    base,
  );
}

/** Writes per-channel programs into the record's working copy. */
export const save_midi_programs = (asset_id, programs, fetcher, base) =>
  revised(asset_id, "programs", { programs }, fetcher, base);

/** Writes earlier working-copy bytes back (undo or redo of an edit). */
export async function replace_midi_working_copy(
  asset_id,
  bytes,
  reason,
  fetcher,
  base,
) {
  const id = encodeURIComponent(asset_id);
  const { revision } = await request(id, {}, fetcher, base);
  const query = new URLSearchParams({ revision, reason });
  return request(
    `${id}/midi/working?${query}`,
    {
      method: "POST",
      headers: { "Content-Type": "audio/midi" },
      body: bytes,
    },
    fetcher,
    base,
  );
}
