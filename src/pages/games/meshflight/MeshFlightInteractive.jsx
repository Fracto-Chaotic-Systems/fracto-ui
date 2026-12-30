import { useEffect, useState, useSyncExternalStore } from "react";
import GamesPlayControls from "../GamesPlayControls.jsx";
import { create_controller_input } from "../controllers/ControllerInput.js";
import {
  create_flight_controls,
  bind_flight_controls,
} from "../controllers/FlightControls.js";
import {
  read_flight_control_settings,
  subscribe_flight_control_settings,
} from "../controllers/useFlightControlSettings.js";
import {
  create_flight_state,
  INITIAL_FLIGHT_STATE,
} from "../flight/FlightState.js";
import { create_auto_pilot } from "../flight/AutoPilot.js";
import { start_flight_simulation } from "../flight/FlightSimulation.js";
import { useAtmosphere } from "../useAtmosphere.js";
import MeshFlightScene from "./MeshFlightScene.jsx";

/**
 * One mount is one flight session, as on the play page: the same input,
 * controls, dynamics, autopilot and dashboard, with the GPU scene instead of
 * the ray-traced canvas. The autopilot starts off here.
 */
export default function MeshFlightInteractive({
  width_px,
  height_px,
  terrain,
  selection,
}) {
  const [pilot] = useState(create_auto_pilot);
  const auto_pilot = useSyncExternalStore(
    pilot.subscribe,
    pilot.get_snapshot,
    pilot.get_snapshot,
  );
  const haze_percent = useAtmosphere();
  const [game_input] = useState(create_controller_input);
  const [flight_controls] = useState(create_flight_controls);
  const [flight_state] = useState(() =>
    create_flight_state(INITIAL_FLIGHT_STATE),
  );
  useEffect(() => {
    if (selection) pilot.fly_to(selection.destination, flight_state);
  }, [selection, pilot, flight_state]);
  useEffect(
    () =>
      bind_flight_controls(game_input, flight_controls, {
        auto_pilot: pilot,
        read_settings: read_flight_control_settings,
        subscribe_settings: subscribe_flight_control_settings,
      }),
    [game_input, flight_controls, pilot],
  );
  useEffect(
    () =>
      start_flight_simulation(flight_state, flight_controls, undefined, pilot),
    [flight_state, flight_controls, pilot],
  );
  return (
    <>
      <MeshFlightScene
        destination={selection?.destination}
        flight_state={flight_state}
        terrain={terrain}
        width_px={width_px}
        height_px={height_px}
        haze_percent={haze_percent}
      />
      <GamesPlayControls
        auto_pilot={auto_pilot}
        on_auto_pilot_change={pilot.set_enabled}
        input={game_input}
        flight_controls={flight_controls}
        flight_state={flight_state}
        width_px={width_px}
        height_px={height_px}
      />
    </>
  );
}
