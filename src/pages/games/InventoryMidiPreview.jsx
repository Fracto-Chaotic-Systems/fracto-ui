import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styled from "styled-components";
import AppText from "../../AppText.jsx";
import { INVENTORY_TEXT, MUSIC_TEXT } from "../../text/GamesText.jsx";
import useMidiPlayer from "./music/useMidiPlayer.js";
import MidiPlayerPanel from "./music/MidiPlayerPanel.jsx";
import { build_midi_display_model } from "./music/MidiDisplayModel.js";
import { inventory_file_url } from "./InventoryModelLoader.js";
import {
  download_icon,
  transport_begin_icon,
  transport_pause_icon,
  transport_play_icon,
} from "../../utils/ui/CoolIcons.jsx";
import CoolIconLink from "../../utils/ui/CoolIconLink.jsx";
import { InventoryNameRow } from "./InventoryStyles.jsx";
import {
  instrument_programs,
  save_midi_programs,
  replace_midi_working_copy,
} from "./InventoryMidiEditApi.js";

const text = (key) => AppText.get(INVENTORY_TEXT[key]);
// The track interface is the whole upper-middle area: no frame of its own, but
// the area keeps its size even when there are few tracks.
const PlayerFrame = styled.section`
  flex: 0 0 60%;
  min-height: 220px;
  min-width: 0;
  display: flex;
  flex-direction: column;
`;
/**
 * Preview for MIDI catalog records: the All Music player (sampled instruments,
 * mixer, instrument assignment and track viewer) loaded with the record's file
 * from the catalog's file route. Reports "ready" or "midi_error".
 */
export default function InventoryMidiPreview({
  asset,
  retry,
  on_status,
  on_warnings,
  on_conductor_tracks,
  controls_host = null,
  // Right-panel spot for the working-copy controls; `on_changed` reloads the
  // record after an edit.
  edit_host = null,
  on_changed,
  // Right-panel spot for Play / Pause / Restart and the time.
  transport_host = null,
}) {
  const player = useMidiPlayer({ restore_recent: false });
  const { open_file } = player;
  // The working copy's current bytes, kept for the edit session's undo stack.
  const loaded_bytes = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(inventory_file_url(asset, asset.model), {
      credentials: "include",
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error("midi_unavailable");
        return response.blob();
      })
      .then((blob) => {
        loaded_bytes.current = blob;
        return open_file(
          new File([blob], asset.midi_file_name || `${asset.name}.mid`),
          {
            remember: false,
          },
        );
      })
      .then(() => {
        if (!controller.signal.aborted) on_status("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) on_status("midi_error");
      });
    return () => controller.abort();
  }, [
    asset.id,
    asset.model,
    asset.name,
    asset.midi_file_name,
    asset.midi_source?.working_sha256,
    retry,
    open_file,
    on_status,
  ]);
  // The player's findings (file and playback) go to the metadata tab.
  const warnings = player.snapshot.warnings;
  const signature = JSON.stringify(warnings);
  useEffect(() => {
    on_warnings?.(JSON.parse(signature));
  }, [signature, on_warnings]);
  // Conductor or empty tracks (no notes) also go to the metadata tab.
  const conductor = useMemo(
    () =>
      player.song
        ? build_midi_display_model(player.song).conductor_tracks.map(
            (track) => ({ index: track.index, name: track.name || "" }),
          )
        : [],
    [player.song],
  );
  const conductor_signature = JSON.stringify(conductor);
  useEffect(() => {
    on_conductor_tracks?.(JSON.parse(conductor_signature));
  }, [conductor_signature, on_conductor_tracks]);
  return (
    <PlayerFrame aria-label={text("midi_view").replace("{name}", asset.name)}>
      <MidiPlayerPanel
        player={player}
        show_warnings={false}
        show_text={false}
        track_controls_host={controls_host}
        status_line="progress"
        show_file_name={false}
        show_conductor_tracks={false}
        show_transport={false}
        show_progress={false}
        fill_tracks
      />
      {transport_host &&
        createPortal(<MidiTransport player={player} />, transport_host)}
      {edit_host &&
        createPortal(
          <MidiEditSession
            asset={asset}
            player={player}
            loaded_bytes={loaded_bytes}
            on_changed={on_changed}
          />,
          edit_host,
        )}
    </PlayerFrame>
  );
}

const minutes = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;

/** Measured facts of a MIDI record: the first section of its metadata tab. */
export function InventoryMidiFacts({ asset }) {
  const midi = asset.midi;
  if (!midi) return null;
  const facts = [
    minutes(midi.duration_s),
    text("midi_tracks").replace("{count}", midi.tracks),
    text("midi_channels").replace("{count}", midi.channels.length),
    text("midi_notes").replace("{count}", midi.notes),
    midi.tempo_bpm ? `${Math.round(midi.tempo_bpm)} BPM` : null,
    midi.time_signature,
    text("midi_programs").replace("{count}", midi.programs.length),
    midi.percussion ? text("midi_percussion") : null,
  ].filter(Boolean);
  return (
    <>
      <h4>{text("midi_facts")}</h4>
      {midi.title && <p>{midi.title}</p>}
      <p>{facts.join(" · ")}</p>
    </>
  );
}

const clock = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/**
 * The "metadata" tab for MIDI records: measured facts, findings (stored parser
 * findings and current playback findings) and the text found in the file at
 * import (copyright notices first, then text, markers, cue points, track and
 * instrument names, with track and time), from which attribution can sometimes
 * be derived.
 */
export function InventoryMidiNotes({
  asset,
  playback_warnings = [],
  conductor_tracks = [],
}) {
  const entries = asset.midi_text ?? [];
  // Parser findings stored with the record, then findings that only playback
  // reports (they depend on the assigned instruments).
  const file_findings = asset.midi_warnings ?? [];
  const stored = new Set(file_findings.map((warning) => warning.code));
  const findings = [
    ...file_findings.map((warning) => ({ ...warning, playback: false })),
    ...playback_warnings
      .filter((warning) => !stored.has(warning.code))
      .map((warning) => ({ ...warning, playback: true })),
  ];
  const finding_text = (warning) =>
    (AppText.get(MUSIC_TEXT[warning.code]) || warning.code).replace(
      "{count}",
      String(warning.count),
    );
  return (
    <>
      <InventoryMidiFacts asset={asset} />
      {conductor_tracks.length > 0 && (
        <>
          <h4>
            {AppText.get(MUSIC_TEXT.conductor_tracks).replace(
              "{count}",
              String(conductor_tracks.length),
            )}
          </h4>
          <ul>
            {conductor_tracks.map((track) => (
              <li key={track.index}>
                {track.name ||
                  AppText.get(MUSIC_TEXT.track_name).replace(
                    "{number}",
                    String(track.index + 1),
                  )}
              </li>
            ))}
          </ul>
        </>
      )}
      {findings.length > 0 && (
        <>
          <h4>{text("midi_findings")}</h4>
          <ul>
            {findings.map((warning) => (
              <li key={`${warning.playback}:${warning.code}`}>
                {finding_text(warning)}
                {warning.playback && ` ${text("midi_findings_playback")}`}
              </li>
            ))}
          </ul>
        </>
      )}
      {!entries.length ? (
        <p>{text("midi_text_empty")}</p>
      ) : (
        <NotesText entries={entries} />
      )}
    </>
  );
}

function NotesText({ entries }) {
  return (
    <>
      <h4>{text("midi_text_heading")}</h4>
      <p>{text("midi_text_help")}</p>
      <dl>
        {entries.map((entry, index) => (
          <div key={index}>
            <dt>
              {text(`midi_text_${entry.kind}`)}
              {entry.track !== null &&
                ` · ${text("midi_text_track").replace("{track}", entry.track)}`}
              {entry.seconds !== null && ` · ${clock(entry.seconds)}`}
            </dt>
            <dd>{entry.text}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

/**
 * The MIDI file's original name, in bold, with a download link for the
 * catalogued file (unchanged since import). Shown in the right panel.
 */
export function InventoryMidiFile({ asset }) {
  if (!asset.midi_file_name) return null;
  // The download icon gives the working copy (what plays and is published);
  // "original" gives the imported file once they differ.
  const label = text("midi_download").replace("{name}", asset.midi_file_name);
  return (
    <InventoryNameRow>
      <span>
        {text("midi_file_label")} <strong>{asset.midi_file_name}</strong>
      </span>
      <a
        href={inventory_file_url(asset, asset.model)}
        download={asset.midi_file_name}
        title={label}
        aria-label={label}
        style={{
          display: "inline-flex",
          color: "#245c78",
          padding: "0.125rem",
        }}
      >
        {download_icon}
      </a>
      {asset.midi_source?.modified && asset.midi_source.path && (
        <a
          href={inventory_file_url(asset, asset.midi_source.path)}
          download={asset.midi_file_name}
          title={text("midi_download_original")}
        >
          {text("midi_original")}
        </a>
      )}
    </InventoryNameRow>
  );
}

/**
 * Edit session for the record's working copy (what plays and what is
 * published; the imported file never changes). Instrument choices made in the
 * player are saved automatically as the file's channel programs. Undo and redo
 * write back the exact earlier content; the stacks last until another record
 * is selected.
 */
function MidiEditSession({ asset, player, loaded_bytes, on_changed }) {
  const [history, set_history] = useState({ undo: [], redo: [] });
  const [state, set_state] = useState({ busy: false, error: null });
  // After a save, wait for the reloaded file before saving again.
  const awaiting = useRef(false);
  useEffect(() => {
    set_history({ undo: [], redo: [] });
    set_state({ busy: false, error: null });
  }, [asset.id]);
  useEffect(() => {
    awaiting.current = false;
  }, [player.song]);
  const { programs, conflicts } = instrument_programs(
    player.song,
    player.instruments,
    player.catalog?.registry,
  );
  const pending = JSON.stringify(programs);
  const apply = async (operation, stacks) => {
    set_state({ busy: true, error: null });
    try {
      await operation();
      set_history(stacks);
      awaiting.current = true;
      set_state({ busy: false, error: null });
      await on_changed?.();
    } catch (error) {
      const conflict = error.message === "file_conflict";
      set_state({
        busy: false,
        error: conflict ? "midi_edit_conflict" : "midi_edit_failed",
      });
      if (conflict) await on_changed?.();
    }
  };
  // Every instrument change is saved to the working copy automatically.
  useEffect(() => {
    if (
      pending === "{}" ||
      conflicts.length ||
      state.busy ||
      awaiting.current ||
      !loaded_bytes.current
    )
      return;
    const timer = setTimeout(() => {
      const before = loaded_bytes.current;
      void apply(() => save_midi_programs(asset.id, JSON.parse(pending)), {
        undo: [...history.undo, before],
        redo: [],
      });
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, conflicts.length, state.busy, asset.id]);
  const step = (from, to, reason) => {
    const target = history[from].at(-1);
    const current = loaded_bytes.current;
    if (!target || !current) return;
    void apply(() => replace_midi_working_copy(asset.id, target, reason), {
      [from]: history[from].slice(0, -1),
      [to]: [...history[to], current],
    });
  };
  return (
    <>
      <InventoryNameRow>
        <button
          disabled={state.busy || !history.undo.length}
          onClick={() => step("undo", "redo", "undo")}
        >
          {text("midi_undo")}
        </button>
        <button
          disabled={state.busy || !history.redo.length}
          onClick={() => step("redo", "undo", "redo")}
        >
          {text("midi_redo")}
        </button>
      </InventoryNameRow>
      {conflicts.length > 0 && (
        <p role="alert">
          {text("midi_channel_conflict").replace(
            "{channels}",
            conflicts.map((channel) => channel + 1).join(", "),
          )}
        </p>
      )}
      {state.error && <p role="alert">{text(state.error)}</p>}
    </>
  );
}

const position = (seconds) => {
  const total = Math.floor(seconds || 0);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

/**
 * Play / Pause / Restart icon buttons and the current time and length, in the
 * right panel. Play resumes after a pause; Restart plays from the beginning.
 */
function MidiTransport({ player }) {
  const { snapshot, loaded, reading } = player;
  const status = snapshot.status;
  const playing = ["playing", "buffering"].includes(status);
  const starting = reading || status === "loading";
  const catalog_pending =
    player.catalog.status === "loading" && !player.catalog.catalog;
  return (
    <InventoryNameRow>
      <CoolIconLink
        title={text(status === "paused" ? "midi_resume" : "midi_play")}
        icon={transport_play_icon}
        disabled={!loaded || playing || starting || catalog_pending}
        on_click={player.play}
      />
      <CoolIconLink
        title={text("midi_pause")}
        icon={transport_pause_icon}
        disabled={!playing}
        on_click={player.pause}
      />
      <CoolIconLink
        title={text("midi_restart")}
        icon={transport_begin_icon}
        disabled={!loaded || starting || catalog_pending}
        on_click={player.restart}
      />
      {loaded && (
        <output aria-label={text("midi_time")}>
          {position(snapshot.position_seconds)} /{" "}
          {position(snapshot.duration_seconds)}
        </output>
      )}
    </InventoryNameRow>
  );
}
