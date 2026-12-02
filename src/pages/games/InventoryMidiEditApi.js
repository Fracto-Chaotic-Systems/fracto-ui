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

/**
 * Mixer settings in the player as per-channel volume and pan to write into
 * the working copy: only settings that differ from neutral (volume 1, centre)
 * are included, and only volume and pan (mute and solo are for listening). A
 * channel whose tracks have different settings is a conflict (MIDI volume and
 * pan are per channel).
 */
export function mix_changes(mix) {
  const by_channel = new Map();
  for (const [route, setting] of Object.entries(mix ?? {})) {
    const match = ROUTE.exec(route);
    if (!match || !setting) continue;
    const channel = Number(match[2]);
    if (!by_channel.has(channel)) by_channel.set(channel, []);
    by_channel.get(channel).push(setting);
  }
  const changes = {},
    conflicts = [];
  for (const [channel, settings] of [...by_channel].sort(
    (a, b) => a[0] - b[0],
  )) {
    const volumes = new Set(settings.map((setting) => setting.volume ?? 1));
    const pans = new Set(settings.map((setting) => setting.pan ?? 0));
    if (volumes.size > 1 || pans.size > 1) {
      // Only a conflict if the channel's routes would change the file.
      if ([...volumes].some((v) => v !== 1) || [...pans].some((p) => p !== 0))
        conflicts.push(channel);
      continue;
    }
    const [volume] = volumes,
      [pan] = pans;
    const change = {};
    if (volume !== 1) change.volume = volume;
    if (pan !== 0) change.pan = pan;
    if (Object.keys(change).length) changes[channel] = change;
  }
  return { mix: changes, conflicts };
}

const KNOWN = new Set(["file_conflict", "invalid_midi_edit"]);
async function request(
  path,
  options = {},
  fetcher = fetch,
  base = import.meta.env.BASE_URL,
) {
  const response = await fetcher(`${base}api/asset/environment-catalog/${path}`, {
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

/**
 * Writes instrument and mixer changes into the record's working copy as one
 * edit: `changes` is `{ programs, mix }`; empty parts are left out.
 */
export const save_midi_channels = (asset_id, changes, fetcher, base) =>
  revised(
    asset_id,
    "channels",
    Object.fromEntries(
      Object.entries(changes ?? {}).filter(
        ([, value]) => value && Object.keys(value).length,
      ),
    ),
    fetcher,
    base,
  );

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
