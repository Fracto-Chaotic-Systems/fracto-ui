import { useEffect, useState, useSyncExternalStore } from "react";
import styled from "styled-components";
import GameController from "../controllers/GameController.jsx";
import { game_controls_layout } from "../GamesPlayControlsLayout.js";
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

const ControllerOverlay = styled.div`
  position: absolute;
  bottom: 1rem;
  left: 50%;
  transform: translateX(-50%);
  width: ${({ $width }) => $width}px;
  height: ${({ $height }) => $height}px;
`;

// Flight plans share the play page's controller without mounting its dashboard.
export default function MeshFlightInteractive({
  screen,
  width_px,
  height_px,
  terrain,
  selection,
}) {
  const [pilot] = useState(create_auto_pilot);
  const { controller_width, controller_height } = game_controls_layout(
    width_px,
    height_px,
  );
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
      <ControllerOverlay $width={controller_width} $height={controller_height}>
        <GameController
          input={game_input}
          flight_controls={flight_controls}
          auto_pilot={auto_pilot}
        />
      </ControllerOverlay>
      <MeshFlightScene
        screen={screen}
        destination={auto_pilot ? selection?.destination : undefined}
        flight_state={flight_state}
        terrain={terrain}
        width_px={width_px}
        height_px={height_px}
        haze_percent={haze_percent}
      />
    </>
  );
}
