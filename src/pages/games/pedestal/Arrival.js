/**
 * How a docent drops onto its pedestal: the light comes on, the docent falls, lands as
 * after a hop, and the light fades. Pure: seconds in, what to show out.
 */
const { min, max, sqrt } = Math;
const GRAVITY = 9.81;
const WAIT = 0.3; // seconds of light before anyone is seen
const HEIGHT = 2; // metres fallen
const FALL = sqrt((2 * HEIGHT) / GRAVITY);
/** The part of the species' "hop" that is a landing: frames falling, touching, standing. */
const HOP = { fall: 18, touch: 24, stand: 39, fps: 30 };
const FADE = 1.2;

export const TOUCH_SECONDS = WAIT + FALL;
export const ARRIVAL_SECONDS = TOUCH_SECONDS + FADE;

const ease = (t) => {
  const x = min(1, max(0, t));
  return x * x * (3 - 2 * x);
};

/**
 * { visible, above, hop, light, hair }: metres above the deck, seconds into the hop (null
 * once standing), light and startled hair from 0 to 1.
 */
export function arrival_at(seconds) {
  const falling = seconds - WAIT,
    after = seconds - TOUCH_SECONDS,
    frame =
      after < 0
        ? max(HOP.fall, HOP.touch + after * HOP.fps)
        : HOP.touch + after * HOP.fps;
  return {
    visible: falling >= 0,
    above: after < 0 ? HEIGHT - (GRAVITY / 2) * max(0, falling) ** 2 : 0,
    hop: frame < HOP.stand ? frame / HOP.fps : null,
    light:
      after < 0
        ? 0.75 * ease(seconds / WAIT) + 0.25 * ease(falling / FALL)
        : 1 - ease(after / FADE),
    hair: after < 0 ? 0.9 : 0.9 * (1 - ease(after / 0.55)),
  };
}

/** Without movement, for those who asked for less of it: only the light, softly. */
export const quiet_arrival_at = (seconds) => ({
  visible: true,
  above: 0,
  hop: null,
  light: 0.5 * ease(seconds / 0.6) * (1 - ease((seconds - 0.9) / FADE)),
  hair: 0,
});
