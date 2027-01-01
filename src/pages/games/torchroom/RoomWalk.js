/**
 * Walking through a torch room as the player, who is a docent: the drop onto the disk in the middle, facing
 * the door, then steps on the carpet and nowhere else. Pure numbers, no three.js and no page: what is held
 * down in (`RoomWalkInput.js`), where the eyes are out (population/PopulationScene.js, `walk`).
 */
import { torch_room_floor } from "@fracto/sdk/game/TorchRoomShell.js";

const { PI, cos, exp, hypot, max, min, sign, sin } = Math;

export const WALK = Object.freeze({
  speed: 1.1, // metres a second, with the stick all the way
  turn: 1.7, // radians a second
  look_up: 1.1,
  steepest: 1.2, // radians up or down
  edge: 0.1, // metres from the middle of the body to the edge of the carpet
  pedestal: 0.25, // to the middle of a pedestal, some of which stand on the west aisle
  door: 0.5, // to the wall, at the door
  view: 68, // degrees, from top to bottom
});
const SWIFT = 9; // how quickly it starts, stops and climbs, per second
const KNEES = { deep: 0.13, seconds: 0.45 }; // as the drop ends
const LOOKS_DOWN = 0.55; // radians, at first, to see where it goes
const STEP = 0.04; // metres that are tried at a time
const EYES = 1.1465 / 1.295; // of a docent's height (kit.json: `eye_l`, `stature`)
const AROUND = Array.from({ length: 12 }, (_, i) => (i * PI) / 6);
const ASIDE = [0, 0.15, 0.3, 0.5, 0.7, 0.9, 1.1].flatMap((a) => [a, -a]);

/** How high the eyes of the docents of a room are, `heights` their own, each in metres. */
export const eyes_of = (heights) =>
  (EYES * heights.reduce((sum, height) => sum + height, 0)) / heights.length;

const ease = (t) => {
  const x = min(1, max(0, t));
  return x * x * (3 - 2 * x);
};

/**
 * What a body stands on, if it has room there: as `torch_room_floor`, or null. From one level to another
 * only the west aisle leads (C-0003): beside the way to the door the carpets end at a side of stone.
 */
export function footing(layout, x, z) {
  const here = torch_room_floor(layout, x, z);
  if (!here || here.surface === "stone") return null;
  const wall = layout.plan.wall * layout.plan.metres_per_unit;
  if (hypot(x, z) > wall - WALK.door) return null;
  for (const angle of AROUND) {
    const at = x + WALK.edge * cos(angle),
      side = torch_room_floor(layout, at, z + WALK.edge * sin(angle));
    if (!side || side.surface === "stone") return null;
    if (side.level !== here.level && at > 0) return null;
  }
  return here;
}

/**
 * `eyes`: metres above the floor. `pedestals`: [{ x, z }]. `arrival`: as a docent's (`long_arrival`), from
 * `height` metres; without it the player is there at once, for those who asked for less movement.
 * `step(input, seconds)` goes on, `input` { forward, aside, turn, look_up } from -1 to 1, and `yaw`, `pitch` in
 * radians on top. `now()`: { at: [x, y, z], yaw, pitch, light, landed }; yaw 0 looks at -Z, as cameras do.
 */
export function create_room_walk(
  layout,
  { eyes, pedestals = [], arrival = null, height = 0 },
) {
  const start = torch_room_floor(layout, 0, 0).y,
    // only those on the carpet can be in the way
    in_the_way = pedestals.filter(({ x, z }) => footing(layout, x, z)),
    fall_from = arrival ? arrival.at(0) : null,
    begins = arrival
      ? (() => {
          let t = 0;
          while (arrival.at(t).drop === null) t += 0.01;
          return t;
        })()
      : 0;
  let time, x, z, feet, yaw, pitch, going;
  const again = () => {
    time = 0;
    x = z = 0;
    feet = start;
    yaw = -PI / 2; // the door is at +X
    pitch = 0;
    going = [0, 0];
  };
  again();
  const landed = () => !fall_from || time >= arrival.touch;

  /** Past a pedestal in the way: round it, on the side where one is already. */
  function clear(px, pz) {
    for (const one of in_the_way) {
      const dx = px - one.x,
        dz = pz - one.z;
      if (hypot(dx, dz) >= WALK.pedestal) continue;
      const wide = dz + sign(dz || 1) * STEP * 0.6,
        far = hypot(dx, wide) || 1;
      return [
        one.x + (dx / far) * (WALK.pedestal + 0.002),
        one.z + (wide / far) * (WALK.pedestal + 0.002),
      ];
    }
    return [px, pz];
  }
  /** One short step. Along the edge, where it cannot go straight on. */
  function go(dx, dz) {
    const was = torch_room_floor(layout, x, z).level;
    for (const angle of ASIDE) {
      const [c, s] = [cos(angle), sin(angle)],
        [nx, nz] = clear(x + c * (dx * c - dz * s), z + c * (dx * s + dz * c)),
        floor = footing(layout, nx, nz);
      if (!floor || (floor.level !== was && nx > 0)) continue;
      x = nx;
      z = nz;
      return;
    }
  }

  return {
    again,
    step(input, seconds) {
      const { forward = 0, aside = 0, turn = 0, look_up = 0 } = input;
      time += seconds;
      if (!landed()) return;
      yaw -= turn * WALK.turn * seconds + (input.yaw ?? 0);
      if (input.level) pitch = 0;
      pitch = min(
        WALK.steepest,
        max(
          -WALK.steepest,
          pitch + look_up * WALK.look_up * seconds + (input.pitch ?? 0),
        ),
      );
      const share = 1 - exp(-SWIFT * seconds),
        much = WALK.speed / max(1, hypot(forward, aside)),
        [c, s] = [cos(yaw), sin(yaw)],
        to = [
          much * (-s * forward + c * aside),
          much * (-c * forward - s * aside),
        ];
      going = going.map((v, i) => v + (to[i] - v) * share);
      const far = hypot(...going) * seconds,
        steps = Math.ceil(far / STEP);
      if (far > 1e-5)
        for (let i = 0; i < steps; i++)
          go((going[0] * seconds) / steps, (going[1] * seconds) / steps);
      feet += (torch_room_floor(layout, x, z).y - feet) * share;
    },
    /** To where somebody is led (`RoomGuide.js`): `at` [x, z], on the carpet. */
    put(next) {
      [x, z] = next.at;
      ({ yaw, pitch } = next);
    },
    now() {
      let up = 0,
        tilt = pitch;
      if (!landed()) {
        const part = min(1, max(0, (time - begins) / (arrival.touch - begins)));
        up = height * (1 - part ** 2);
        tilt = -LOOKS_DOWN * (1 - ease((part - 0.55) / 0.45));
      } else if (fall_from) {
        const after = (time - arrival.touch) / KNEES.seconds;
        if (after < 1) up = -KNEES.deep * sin(PI * after ** 0.7);
      }
      return {
        at: [x, feet + eyes + up, z],
        feet,
        yaw,
        pitch: tilt,
        light: arrival ? arrival.at(time).light : 0,
        landed: landed(),
      };
    },
  };
}
