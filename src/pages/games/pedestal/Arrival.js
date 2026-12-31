/**
 * How a docent drops onto its pedestal: the torch's light comes on, the docent comes
 * down and lands (the species' movement "drop"), and the light fades. Pure: seconds in, what to show out.
 */
const { min, max } = Math;
export const ARRIVAL_MOVEMENT = "drop";
export const ARRIVAL_WAIT = 0.3; // seconds of light before anyone is seen
const WAIT = ARRIVAL_WAIT;
const FALL = 19 / 30; // seconds in "drop" until the feet are down (controls.py, DROP_TOUCH)
const FADE = 1.2; // the light, after the landing
const LONG = 72 / 30; // all of "drop": the delight outlasts the light a little

export const TOUCH_SECONDS = WAIT + FALL;
export const ARRIVAL_SECONDS = WAIT + LONG;
/** A drop that is played over and over: standing this long before the next. */
export const REPEAT_SECONDS = 1.5;

const ease = (t) => {
  const x = min(1, max(0, t));
  return x * x * (3 - 2 * x);
};

/** { drop, light }: seconds into "drop" (null: not to be seen yet), light from 0 to 1. */
export function arrival_at(seconds) {
  const falling = seconds - WAIT,
    after = seconds - TOUCH_SECONDS;
  return {
    drop: falling >= 0 ? falling : null,
    light:
      after < 0
        ? 0.75 * ease(seconds / WAIT) + 0.25 * ease(falling / FALL)
        : 1 - ease(after / FADE),
  };
}

/** Without movement, for those who asked for less of it: only the light, softly. */
export const quiet_light_at = (seconds) =>
  0.5 * ease(seconds / 0.6) * (1 - ease((seconds - 0.9) / FADE));

const CLIP = 1.93; // metres from which "drop" itself falls, and
const PULL = (2 * CLIP) / FALL ** 2; // how fast it gets faster
/**
 * The same from further up, `height` metres: { at(seconds), touch, seconds }. `at` also says how far
 * `above` its fall in "drop" the docent is, in metres. It falls freely all the way, and as it lands it
 * is in "drop" as ever.
 */
export function long_arrival(height) {
  const fall = Math.sqrt((2 * height) / PULL),
    before = max(0, fall - FALL), // it falls so long before "drop" begins
    touch = WAIT + before + FALL;
  return {
    touch,
    seconds: ARRIVAL_SECONDS + before,
    at(seconds) {
      const falling = seconds - WAIT,
        drop = falling - before,
        of = (from, part) => from * (1 - min(1, max(0, part)) ** 2);
      return {
        // the light is there when the fall begins, and brightest as it ends
        light: arrival_at(
          falling < 0
            ? seconds
            : WAIT +
                max(0, min(falling / fall, 1) * FALL) +
                max(0, falling - fall),
        ).light,
        drop: falling >= 0 ? max(0, drop) : null,
        above:
          falling >= 0
            ? max(0, of(height, falling / fall) - of(CLIP, drop / FALL))
            : 0,
      };
    },
  };
}
