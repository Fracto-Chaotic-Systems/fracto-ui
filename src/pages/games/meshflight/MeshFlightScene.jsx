import { useEffect, useRef, useState } from "react";
import styled from "styled-components";
import AppText from "../../../AppText.jsx";
import AppSettings from "../../../AppSettings.jsx";
import { KEY_GAMES_FLIGHT_MESH_SERVER } from "../../../settings/GamesSettings.jsx";
import { MESH_FLIGHT_TEXT } from "../../../text/GamesText.jsx";
import TilesBackend from "../../../backend/TilesBackend.jsx";
import SettingsDrawer from "../SettingsDrawer.jsx";
import { FullScreenSwitch } from "../FullScreenDisplay.jsx";
import { relief_preferences } from "./MeshFlightRelief.js";
import { FLIGHT_BUDGETS, horizon_peak } from "./MeshFlightSelection.js";
import { start_mesh_flight_scene } from "./MeshFlightRuntime.js";

import {
  development_flight_source,
  lab_flight_reader,
  saved_flight_source,
} from "./MeshFlightSource.js";
const SceneCanvas = styled.canvas`
  position: absolute;
  inset: 0;
  z-index: -1;
  width: 100%;
  height: 100%;
  display: block;
  pointer-events: none;
  background: #91bede;
`;
const SceneStats = styled.details`
  position: absolute;
  top: 0.5rem;
  left: 0.5rem;
  padding: 0.25rem 0.5rem;
  border-radius: 0.25rem;
  background: #000000a0;
  color: #ffffff;
  font-family: monospace;
  font-size: 0.75rem;
  line-height: 1.4;
  white-space: pre;
  max-width: calc(100% - 5rem);
  max-height: calc(100% - 2rem);
  overflow: auto;
  summary {
    cursor: pointer;
  }
  &[open] {
    background: #101c29ed;
  }
`;
const SceneError = styled.div`
  position: absolute;
  top: 1rem;
  left: 1rem;
  padding: 0.5rem 0.75rem;
  background: #fffffff0;
  color: #333333;
  border-radius: 0.25rem;
  font-size: 0.875rem;
  button {
    margin-left: 0.5rem;
  }
`;

const Options = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.85rem;
  margin-top: 0.75rem;
  label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.35rem;
    flex-wrap: wrap;
    font-variant-numeric: tabular-nums;
  }
  select,
  input,
  button {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    margin: 0;
    font: inherit;
  }
  select,
  button {
    padding: 0.375rem;
  }
`;
const key = "fracto.mesh-flight.relief";
function preferences() {
  try {
    return relief_preferences(JSON.parse(localStorage.getItem(key)));
  } catch {
    /* Private browsing or first visit */
  }
  return relief_preferences();
}
const text = (k) => AppText.get(MESH_FLIGHT_TEXT[k]);
const metric = (value) => value?.toFixed(1) ?? "-";
const stats_text = (stats) =>
  [
    `${AppText.get(MESH_FLIGHT_TEXT.frame_time)} ${stats.frame_ms.toFixed(1)} / ${stats.worst_frame_ms.toFixed(1)} / ${stats.cpu_ms.toFixed(2)}`,
    `${AppText.get(MESH_FLIGHT_TEXT.altitude)} ${stats.altitude_world.toExponential(3)}`,
    `${AppText.get(MESH_FLIGHT_TEXT.grid_level)} ${stats.grid_level}`,
    `${AppText.get(MESH_FLIGHT_TEXT.drawn)} ${stats.draw_calls} / ${stats.triangles}`,
    ...(stats.flight
      ? [
          text("terrain") +
            " " +
            stats.flight.levels +
            " · " +
            stats.flight.detail,
          text("first") + " " + (stats.flight.first?.toFixed(0) ?? "-"),
          ...(stats.flight.routeTotal
            ? [
                `${text("route")} ${stats.flight.routeReady} / ${stats.flight.routeTotal}`,
                `${text("eta")} ${metric(stats.flight.eta)}`,
              ]
            : []),
          `${text("cache")} ${stats.flight.cacheHits} / ${stats.flight.networkReads}`,
          `${text("rate")} ${metric(stats.flight.hitRate)} / ${metric(stats.flight.storageMB)}`,
          `${text("transfer")} ${metric(stats.flight.latency)} / ${metric(stats.flight.throughput)}`,
          `${text("costs")} ${stats.flight.costs.map(metric).join(" / ")}`,
          `${text("pending")} ${stats.flight.pending.join(" / ")}`,
          text("gaps") +
            " " +
            (stats.flight.gaps ?? "-") +
            " / " +
            stats.flight.errors,
          text("sample") +
            " " +
            [
              stats.flight.range?.low,
              stats.flight.range?.high,
              stats.flight.sample,
            ]
              .map((v) => v?.toFixed(3) ?? "-")
              .join(" / "),
        ]
      : []),
  ].join("\n");

/** Full-area WebGL canvas for mesh flight, with a frame counter. */
export default function MeshFlightScene({
  screen,
  flight_state,
  width_px,
  height_px,
  destination,
  haze_percent,
  terrain,
}) {
  const [relief, setRelief] = useState(preferences);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const allowLab =
    import.meta.env.DEV && development_flight_source(window.location);
  const [source, setSource] = useState(() =>
    saved_flight_source(
      AppSettings.get(KEY_GAMES_FLIGHT_MESH_SERVER),
      allowLab,
    ),
  );
  const [budget, setBudget] = useState(FLIGHT_BUDGETS.at(-1));
  const canvas_ref = useRef(null),
    runtime_ref = useRef(null);
  const [failed, set_failed] = useState(false),
    [attempt, set_attempt] = useState(0),
    [stats, set_stats] = useState(null);
  useEffect(() => {
    const runtime = start_mesh_flight_scene(canvas_ref.current, flight_state, {
      on_error: () => set_failed(true),
      on_stats: set_stats,
    });
    runtime_ref.current = runtime;
    return () => {
      runtime.destroy();
      runtime_ref.current = null;
    };
  }, [flight_state, attempt]);
  useEffect(() => {
    if (terrain === undefined) {
      let api = TilesBackend;
      if (import.meta.env.DEV && source !== "local") {
        api = lab_flight_reader(source);
      }
      runtime_ref.current?.connect?.(api, () => set_attempt((v) => v + 1));
    } else runtime_ref.current?.set_terrain?.(terrain);
  }, [terrain, flight_state, attempt, source]);
  useEffect(() => {
    runtime_ref.current?.configure?.({ ...relief, budget, destination });
    try {
      localStorage.setItem(key, JSON.stringify(relief));
    } catch {
      /* optional */
    }
  }, [budget, destination, relief, flight_state, terrain, attempt, source]);
  useEffect(() => {
    runtime_ref.current?.resize(width_px, height_px);
    runtime_ref.current?.set_haze(haze_percent);
  }, [width_px, height_px, haze_percent, flight_state, attempt]);
  return (
    <>
      <SceneCanvas
        key={attempt}
        ref={canvas_ref}
        role="img"
        aria-label={AppText.get(MESH_FLIGHT_TEXT.view)}
      />
      {stats && !failed && (
        <SceneStats>
          <summary>
            {text("frame_rate")} {stats.frames_per_second.toFixed(1)}
          </summary>
          {stats_text(stats)}
        </SceneStats>
      )}
      {terrain === undefined && (
        <SettingsDrawer
          bounds={{ width: width_px, height: height_px }}
          open={settingsOpen}
          on_open={setSettingsOpen}
        >
          <Options>
            <FullScreenSwitch screen={screen} />
            {allowLab && (
              <label>
                {text("source")}
                <select
                  value={source}
                  onChange={(e) => {
                    const next = e.target.value;
                    setSource(next);
                    try {
                      AppSettings.on_settings_changed({
                        [KEY_GAMES_FLIGHT_MESH_SERVER]: next,
                      });
                    } catch {
                      // Keep the selected server for this session if storage is full.
                    }
                    set_stats(null);
                    set_failed(false);
                    set_attempt((v) => v + 1);
                  }}
                >
                  <option value="98">10.0.0.98</option>
                  <option value="182">10.0.0.182</option>
                  <option value="local">localhost</option>
                </select>
              </label>
            )}
            <label>
              {text("budget")}
              <select
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
              >
                {FLIGHT_BUDGETS.map((limit) => (
                  <option key={limit} value={limit}>
                    {limit.toLocaleString()}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {text("side")}
              <select
                value={relief.side}
                onChange={(e) => setRelief({ ...relief, side: e.target.value })}
              >
                <option value="beneath">{text("beneath")}</option>
                <option value="topside">{text("topside")}</option>
              </select>
            </label>
            <label>
              {text("peak")}
              <span>
                {relief.angle}° / k {horizon_peak(relief.angle).toFixed(2)}
              </span>
              <input
                aria-label={text("peak")}
                type="range"
                min="-25"
                max="30"
                value={relief.angle}
                onChange={(e) =>
                  setRelief({ ...relief, angle: Number(e.target.value) })
                }
              />
            </label>
            {["grey", "pattern"].map((region) => (
              <label key={region}>
                {text(region)}
                <span>{relief[region]}%</span>
                <input
                  type="range"
                  min="0"
                  max="200"
                  aria-label={text(region)}
                  aria-valuetext={relief[region] + "%"}
                  value={relief[region]}
                  onChange={(e) =>
                    setRelief({ ...relief, [region]: Number(e.target.value) })
                  }
                />
              </label>
            ))}
            {stats?.flight?.errors > 0 && (
              <button onClick={() => runtime_ref.current.retry_tiles()}>
                {text("retry")} ({stats.flight.errors})
              </button>
            )}
          </Options>
        </SettingsDrawer>
      )}
      {failed && (
        <SceneError role="alert">
          {AppText.get(MESH_FLIGHT_TEXT.error)}
          <button
            type="button"
            onClick={() => {
              set_failed(false);
              set_stats(null);
              set_attempt((value) => value + 1);
            }}
          >
            {AppText.get(MESH_FLIGHT_TEXT.retry)}
          </button>
        </SceneError>
      )}
    </>
  );
}
