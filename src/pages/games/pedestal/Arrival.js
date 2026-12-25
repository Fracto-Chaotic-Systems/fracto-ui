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
