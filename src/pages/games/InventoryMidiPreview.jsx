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
  mix_changes,
  save_midi_channels,
  replace_midi_working_copy,
} from "./InventoryMidiEditApi.js";
import MidiEditSession from "./MidiEditSession.js";
import { transport_controls } from "./MidiTransportState.js";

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
 * Preview for MIDI catalog records: the MIDI player (sampled instruments,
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
  const player = useMidiPlayer();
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
      <MidiPlayerPanel player={player} track_controls_host={controls_host} />
      {transport_host &&
        createPortal(<MidiTransport player={player} />, transport_host)}
      {edit_host &&
        createPortal(
          <MidiEditControls
            key={asset.id}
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
 * Undo / redo for the record's working copy, in the right panel. The session
 * (`MidiEditSession.js`) saves instrument choices and mixer volume/pan made in
 * the player automatically and writes back exact earlier content; it lasts until another
 * record is selected (the component is keyed by record id).
 */
const NO_EDITS = { can_undo: false, can_redo: false, busy: false, error: null };

function MidiEditControls({ asset, player, loaded_bytes, on_changed }) {
  const [view, set_view] = useState(NO_EDITS);
  const changed = useRef(on_changed);
  useEffect(() => {
    changed.current = on_changed;
  }, [on_changed]);
  const session = useRef(null);
  useEffect(() => {
    const current = new MidiEditSession({
      asset_id: asset.id,
      current_bytes: () => loaded_bytes.current,
      save_changes: save_midi_channels,
      replace_working_copy: replace_midi_working_copy,
      on_changed: () => changed.current?.(),
      on_update: set_view,
    });
    session.current = current;
    return () => {
      current.detach();
      session.current = null;
    };
  }, [asset.id, loaded_bytes]);
  useEffect(() => {
    session.current?.reloaded();
  }, [player.song]);
  const { programs, conflicts } = instrument_programs(
    player.song,
    player.instruments,
    player.catalog?.registry,
  );
  const { mix, conflicts: mix_conflicts } = mix_changes(player.mix);
  const pending = JSON.stringify({ programs, mix });
  const conflicting = [...conflicts, ...mix_conflicts].join(",");
  // Saving reloads the file, which would stop playback and lose a pause's
  // position: changes made while playing or paused wait until it ends or stops.
  const hold = ["playing", "buffering", "paused"].includes(
    player.snapshot.status,
  );
  const waiting = hold && Object.keys(mix).length > 0;
  // Every instrument and mixer change is proposed; the session saves it after
  // a short delay (and again once a save or reload has finished).
  useEffect(() => {
    session.current?.propose(
      JSON.parse(pending),
      conflicting ? conflicting.split(",").map(Number) : [],
      { hold },
    );
  }, [pending, conflicting, hold, view]);
  return (
    <>
      <InventoryNameRow>
        <button
          disabled={!view.can_undo}
          onClick={() => void session.current?.undo()}
        >
          {text("midi_undo")}
        </button>
        <button
          disabled={!view.can_redo}
          onClick={() => void session.current?.redo()}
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
      {mix_conflicts.length > 0 && (
        <p role="alert">
          {text("midi_mix_conflict").replace(
            "{channels}",
            mix_conflicts.map((channel) => channel + 1).join(", "),
          )}
        </p>
      )}
      {waiting && <p role="status">{text("midi_mix_waiting")}</p>}
      {view.error && <p role="alert">{text(view.error)}</p>}
    </>
  );
}

/**
 * Play / Pause / Restart icon buttons and the current time and length, in the
 * right panel. Play resumes after a pause; Restart plays from the beginning.
 */
function MidiTransport({ player }) {
  const controls = transport_controls(player);
  return (
    <InventoryNameRow>
      <CoolIconLink
        title={text(controls.play.label)}
        icon={transport_play_icon}
        disabled={controls.play.disabled}
        on_click={player.play}
      />
      <CoolIconLink
        title={text("midi_pause")}
        icon={transport_pause_icon}
        disabled={controls.pause.disabled}
        on_click={player.pause}
      />
      <CoolIconLink
        title={text("midi_restart")}
        icon={transport_begin_icon}
        disabled={controls.restart.disabled}
        on_click={player.restart}
      />
      {controls.time && (
        <output aria-label={text("midi_time")}>{controls.time}</output>
      )}
    </InventoryNameRow>
  );
}
