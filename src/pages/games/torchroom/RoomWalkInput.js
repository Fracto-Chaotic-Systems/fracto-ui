/**
 * What the player does with the on-screen game controller, the keys and the picture itself, as `RoomWalk.js`
 * wants it. Left stick: ahead, back and turning, so that one hand is enough; right stick: looking round. The
 * arrow pad and the arrow keys do as the left stick, WASD walk, and dragging the picture looks round.
 */
import {
  DEFAULT_FLIGHT_CONTROL_SETTINGS,
  normalize_flight_control_settings,
} from "../controllers/FlightControlSettings.js";
import { map_flight_controls } from "../controllers/FlightControlMapping.js";

const PAD = { up: 12, down: 13, left: 14, right: 15 };
const KEYS = {
  ArrowUp: "ahead",
  KeyW: "ahead",
  ArrowDown: "back",
  KeyS: "back",
  ArrowLeft: "left",
  ArrowRight: "right",
  KeyA: "aside_left",
  KeyD: "aside_right",
};
const DRAG = 0.004; // radians for each pixel
const clamp = (value) => Math.max(-1, Math.min(1, value));

/**
 * Sticks and arrow pad (`ControllerInput.js`) as { forward, turn, look_up, actions }. How far a stick must
 * move and how strongly it answers are as set for the game. The controller's quarter strength is for flying:
 * a walk is slow enough.
 */
export function read_pad(state, settings) {
  const { dead_zone, sensitivity } =
      normalize_flight_control_settings(settings),
    { move_x, move_y, look_x, look_y } = map_flight_controls(
      { ...state, axis_scale: 1, buttons: [] },
      { ...DEFAULT_FLIGHT_CONTROL_SETTINGS, dead_zone, sensitivity },
    ),
    held = (name) => (state.buttons[PAD[name]]?.pressed ? 1 : 0),
    forward = clamp(move_y + held("up") - held("down")),
    steer = clamp(move_x + held("right") - held("left"));
  return {
    forward,
    turn: clamp(steer + look_x),
    look_up: look_y,
    actions: [
      ...(forward || steer ? ["move"] : []),
      ...(look_x || look_y ? ["look"] : []),
    ],
  };
}

const NOTHING = Object.freeze({ actions: Object.freeze([]) });

/**
 * `pad`: a `create_controller_input()`; `get_settings`: the player's for the controls. `read()` gives what
 * is held, and once what was dragged. `shown`: what the controller's own panel says ({ subscribe, get_snapshot }).
 */
export function bind_walk_input({ canvas, pad, get_settings }) {
  const held = new Set(),
    listeners = new Set();
  let from = null, // the pointer that drags
    yaw = 0,
    pitch = 0,
    level = false,
    snapshot = NOTHING;
  const typing = ({ target }) =>
    target?.closest?.("input, select, textarea, [contenteditable]");
  const key_down = (event) => {
    const action = KEYS[event.code];
    if (!action || event.ctrlKey || event.metaKey || event.altKey) return;
    if (typing(event)) return;
    held.add(action);
    event.preventDefault();
  };
  const key_up = (event) => held.delete(KEYS[event.code]);
  const let_go = () => {
    held.clear();
    from = null;
  };
  const press = (event) => {
    if (from || event.button) return;
    from = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture?.(event.pointerId);
  };
  const drag = (event) => {
    if (event.pointerId !== from?.id) return;
    yaw -= (event.clientX - from.x) * DRAG; // the picture goes along with the hand
    pitch += (event.clientY - from.y) * DRAG;
    from = { id: from.id, x: event.clientX, y: event.clientY };
  };
  const release = (event) => {
    if (event.pointerId === from?.id) from = null;
  };
  const listen = [
    [window, "keydown", key_down],
    [window, "keyup", key_up],
    [window, "blur", let_go],
    [canvas, "pointerdown", press],
    [canvas, "pointermove", drag],
    [canvas, "pointerup", release],
    [canvas, "pointercancel", release],
  ];
  for (const [target, name, act] of listen) target.addEventListener(name, act);
  const off = [
    pad.subscribe((state) => {
      const { actions } = read_pad(state, get_settings());
      if (actions.join() === snapshot.actions.join()) return;
      snapshot = Object.freeze({ actions: Object.freeze(actions) });
      for (const listener of listeners) listener();
    }),
    // a tap on the right stick looks straight ahead again
    pad.subscribe_stick_reset((stick) => {
      if (stick === 1) level = true;
    }),
  ];
  return {
    shown: {
      get_snapshot: () => snapshot,
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    read() {
      const on = (name) => (held.has(name) ? 1 : 0),
        sticks = read_pad(pad.get_snapshot(), get_settings()),
        all = {
          forward: clamp(sticks.forward + on("ahead") - on("back")),
          aside: on("aside_right") - on("aside_left"),
          turn: clamp(sticks.turn + on("right") - on("left")),
          look_up: sticks.look_up,
          yaw,
          pitch,
          level,
          held: !!from, // the picture
        };
      yaw = pitch = 0;
      level = false;
      return all;
    },
    dispose() {
      for (const [target, name, act] of listen)
        target.removeEventListener(name, act);
      for (const stop of off) stop();
      listeners.clear();
    },
  };
}
