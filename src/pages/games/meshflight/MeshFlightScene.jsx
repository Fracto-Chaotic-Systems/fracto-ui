import { useEffect, useRef, useState } from "react";
import styled from "styled-components";
import AppText from "../../../AppText.jsx";
import { MESH_FLIGHT_TEXT } from "../../../text/GamesText.jsx";
import { start_mesh_flight_scene } from "./MeshFlightRuntime.js";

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
const SceneStats = styled.div`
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
  pointer-events: none;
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

const stats_text = (stats) =>
  [
    `${AppText.get(MESH_FLIGHT_TEXT.frame_rate)} ${stats.frames_per_second.toFixed(1)}`,
    `${AppText.get(MESH_FLIGHT_TEXT.frame_time)} ${stats.frame_ms.toFixed(1)} / ${stats.worst_frame_ms.toFixed(1)} / ${stats.cpu_ms.toFixed(2)}`,
    `${AppText.get(MESH_FLIGHT_TEXT.altitude)} ${stats.altitude_world.toExponential(3)}`,
    `${AppText.get(MESH_FLIGHT_TEXT.grid_level)} ${stats.grid_level}`,
    `${AppText.get(MESH_FLIGHT_TEXT.drawn)} ${stats.draw_calls} / ${stats.triangles}`,
  ].join("\n");

/** Full-area WebGL canvas for mesh flight, with a frame counter. */
export default function MeshFlightScene({
  flight_state,
  width_px,
  height_px,
  haze_percent,
  terrain,
}) {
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
    runtime_ref.current?.set_terrain?.(terrain);
  }, [terrain, flight_state, attempt]);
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
      {stats && !failed && <SceneStats>{stats_text(stats)}</SceneStats>}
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
