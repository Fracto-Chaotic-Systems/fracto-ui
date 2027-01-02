import {
  ARRIVAL_MOVEMENT,
  ARRIVAL_WAIT,
  arrival_at,
} from "../pedestal/Arrival.js";
import {
  inverse,
  multiply,
  pose_at,
  rotate,
  values_at,
} from "./KitMovement.js";

/**
 * Scripts: what a character is told to do, one direction after the other
 * (fracto-script/1, ADR-0031). A step names exactly one direction:
 *
 *   { "movement": "hop" }   one of the species' movements, from beginning to end
 *   { "sign": "to-attend" } a sign of the vocabulary (root ADR-0043), from standing at ease to standing at ease
 *   { "sign": "hello-afar", "manner": "flirt" } the same, and how it is meant: a movement that qualifies it
 *   { "script": "intro" }   all steps of another script, as if a function were called
 *
 * Every step begins where the one before it ended, in place and in direction, so a
 * script need not know what comes before or after it. A new kind of direction (walking
 * a path, say) is a new entry in DIRECTIONS that says which parts it is made of.
 */
export const SCRIPT_SCHEMA = "fracto-script/1";
const JOIN = 0.2; // seconds in which a pose that does not fit is taken over by the next
const MOST_PARTS = 500;
const ROOT = "Root";

const DIRECTIONS = {
  movement: async (name, { movement }, path) => [
    { name, path, movement: await movement(name) },
  ],
  sign: async (name, { sign }, path, manner) => [
    {
      name: manner ? `${name} (${manner})` : name,
      path,
      movement: await sign(name, { manner }),
    },
  ],
  script: (name, libraries, path) => read_script(name, libraries, path),
};

export function open_script(doc) {
  const { schema, name, steps } = doc ?? {};
  if (schema !== SCRIPT_SCHEMA || !Array.isArray(steps) || !steps.length)
    throw new Error("script_schema");
  return {
    name,
    steps: steps.map((step) => {
      const { manner = null, ...one } = step ?? {},
        kinds = Object.keys(one);
      if (
        kinds.length !== 1 ||
        !Object.hasOwn(DIRECTIONS, kinds[0]) ||
        (manner && kinds[0] !== "sign")
      )
        throw new Error("script_direction_unknown");
      return { kind: kinds[0], given: one[kinds[0]], manner };
    }),
  };
}

async function read_script(name, libraries, above) {
  if (above.includes(name)) throw new Error("script_calls_itself");
  const { steps } = open_script(await libraries.script(name)),
    parts = [];
  for (const { kind, given, manner } of steps) {
    parts.push(
      ...(await DIRECTIONS[kind](given, libraries, [...above, name], manner)),
    );
    if (parts.length > MOST_PARTS) throw new Error("script_too_long");
  }
  return parts;
}

/**
 * A script made ready to play: `libraries.script(name)`, `libraries.movement(name)` and `libraries.sign(name)`
 * give what it names. Its parts are movements in a row, with the seconds they begin.
 */
export async function prepare_script(name, libraries) {
  let start = 0;
  const parts = (await read_script(name, libraries, [])).map((part) => {
    const lead = part.name === ARRIVAL_MOVEMENT ? ARRIVAL_WAIT : 0, // light, nobody yet
      seconds = lead + (part.movement.frames - 1) / part.movement.fps,
      placed = { ...part, lead, seconds, start };
    start += seconds;
    return placed;
  });
  return { name, parts, seconds: start };
}

/** Which part it is, `seconds` into the script; the last one is held. */
export function part_at({ parts }, seconds) {
  let i = parts.length - 1;
  while (i > 0 && seconds < parts[i].start) i--;
  return i;
}

const end_of = ({ movement }) => (movement.frames - 1) / movement.fps;
const HERE = { move: [0, 0, 0], turn: [0, 0, 0, 1] };

/** Where the root goes when the movement is begun somewhere else. */
function carry(body, pose, from) {
  const j = body.joint[ROOT],
    rest = body.rest_place[j],
    moved = rotate(
      from.turn,
      pose.places[j].map((x, k) => x - rest[k]),
    );
  pose.places[j] = moved.map((x, k) => x + rest[k] + from.move[k]);
  pose.turns[j] = multiply(from.turn, pose.turns[j]);
  return pose;
}

/** Where each part begins, and last where all ends. A drop comes down on the pedestal. */
export function places_of(body, script) {
  body.starts ??= new WeakMap();
  if (!body.starts.has(script)) {
    const j = body.joint[ROOT],
      list = [];
    let from = HERE;
    for (const part of script.parts) {
      if (part.name === ARRIVAL_MOVEMENT) from = HERE;
      list.push(from);
      const { places, turns } = carry(
        body,
        pose_at(body, part.movement, end_of(part)),
        from,
      );
      from = {
        move: places[j].map((x, k) => x - body.rest_place[j][k]),
        turn: multiply(turns[j], inverse(body.rest_turn[j])),
      };
    }
    list.push(from);
    body.starts.set(script, list);
  }
  return body.starts.get(script);
}

function mix(a, b, t) {
  const turns = a.turns.map((q, i) => {
      const to = b.turns[i],
        same = q.reduce((sum, x, k) => sum + x * to[k], 0) < 0 ? -1 : 1,
        out = q.map((x, k) => x * same * (1 - t) + to[k] * t),
        long = Math.hypot(...out);
      return out.map((x) => x / long);
    }),
    places = a.places.map((p, i) =>
      p.map((x, k) => x * (1 - t) + b.places[i][k] * t),
    ),
    values = {};
  for (const name of new Set([
    ...Object.keys(a.values),
    ...Object.keys(b.values),
  ]))
    values[name] = (a.values[name] ?? 0) * (1 - t) + (b.values[name] ?? 0) * t;
  return {
    turns,
    places,
    values,
    holds: b.holds,
    signs: b.signs ?? a.signs,
  };
}

/**
 * One individual, `seconds` into a script: `pose` (null: not to be seen yet), the values
 * `ahead` seconds later (`soon`), how far it has moved from the pedestal (`moved`, in the
 * kit's axes) and the pedestal's light, which outlasts the drop.
 */
export function perform_at(body, script, seconds, ahead = 0) {
  const i = part_at(script, seconds),
    part = script.parts[i],
    local = Math.min(seconds - part.start, part.seconds) - part.lead,
    from = places_of(body, script);
  const drop = script.parts.findLastIndex(
      ({ name }, k) => k <= i && name === ARRIVAL_MOVEMENT,
    ),
    since = drop < 0 ? null : seconds - script.parts[drop].start,
    light = since === null ? 0 : arrival_at(since).light;
  if (local < 0)
    return { index: i, pose: null, soon: {}, moved: HERE.move, since, light };
  let pose = carry(body, pose_at(body, part.movement, local), from[i]);
  if (i && local < JOIN && part.name !== ARRIVAL_MOVEMENT) {
    const before = script.parts[i - 1],
      last = pose_at(body, before.movement, end_of(before)),
      t = local / JOIN;
    pose = mix(carry(body, last, from[i - 1]), pose, t * t * (3 - 2 * t));
  }
  const root = body.joint[ROOT];
  return {
    index: i,
    pose,
    soon: values_at(part.movement, local + ahead),
    moved: pose.places[root].map((x, k) => x - body.rest_place[root][k]),
    since,
    light,
  };
}
