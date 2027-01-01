import { DIGITS, REST, is_shape, rounded } from "./HandPose.js";

/**
 * Shapes of the hand, by name, on their way between the editor, this browser and the project. Every change is kept in the
 * browser at once and saved to the project a moment later; once it is there, the browser forgets it. A change that could not be
 * saved is tried again. If somebody else has saved the same shape meanwhile, the user is asked.
 */
const SOON = 600; // ms after the last change
const AGAIN = 10000;

const as_text = ({ wrist, arm, fingers, motion }) =>
  JSON.stringify([
    wrist,
    arm ?? [0, 0, 0],
    DIGITS.map((name) => fingers[name]),
    motion?.finger ?? null,
    motion
      ? motion.positions.map(({ at, wrist: w, arm, stop }) => [
          at,
          w,
          arm,
          !!stop,
        ])
      : [],
  ]);
const same = (a, b) => as_text(a) === as_text(b);
const only_shape = ({ wrist, arm, fingers, motion }) => ({
  wrist,
  ...(arm && { arm }),
  fingers,
  ...(motion && { motion }),
});

/**
 * `drafts`: what the browser has kept, by name: a shape and, as `base`, the revision that it was made from. Without `base` it is
 * from before there was anything to compare with, and counts as newer. `load()`: { shapes }; `save(name, { revision, shape })`.
 */
export function create_hand_shapes({
  drafts = {},
  load,
  save,
  keep,
  later = (run, ms) => setTimeout(run, ms),
  never = (timer) => clearTimeout(timer),
}) {
  let mine = Object.fromEntries(
      Object.entries(drafts)
        // for some hours on December 31, 2026 an arm was two angles; the hand itself is worth keeping
        .map(([name, shape]) => {
          if (shape?.arm?.length !== 2) return [name, shape];
          const { arm: _, ...hand } = shape;
          return [name, hand];
        })
        .filter(([, shape]) => is_shape(shape)),
    ),
    saved = null, // not known yet
    clash = {}, // name: what somebody else has saved
    failed = false,
    busy = false,
    timer = null,
    closed = false,
    listener = null;
  const has = (name) => Object.hasOwn(mine, name);
  const revision = (name) => saved?.[name]?.revision ?? "none";
  const shape = (name) =>
    has(name)
      ? only_shape(mine[name])
      : saved?.[name]
        ? only_shape(saved[name])
        : null;
  const state = () => {
    const names = [
      ...new Set([...Object.keys(saved ?? {}), ...Object.keys(mine)]),
    ];
    return {
      shapes: Object.fromEntries(
        names
          .map((name) => [name, shape(name)])
          .filter(([, each]) => !same(each, REST)),
      ),
      clash: Object.keys(clash),
      status: failed
        ? "not_saved"
        : Object.keys(mine).some((name) => !clash[name])
          ? "saving"
          : "saved",
    };
  };
  const tell = () => {
    listener?.(state());
  };
  const in_time = (ms) => {
    never(timer);
    if (!closed) timer = later(run, ms);
  };
  const take = (shapes) => {
    saved = Object.fromEntries(
      Object.entries(shapes).filter(([, each]) => is_shape(each)),
    );
    clash = {};
    for (const [name, own] of Object.entries(mine)) {
      if (saved[name] && same(own, saved[name])) delete mine[name];
      else if (own.base !== undefined && own.base !== revision(name))
        clash[name] = true;
      else mine[name] = { ...own, base: revision(name) };
    }
    keep(mine);
  };
  async function run() {
    if (busy || closed) return;
    busy = true;
    try {
      if (!saved) take((await load()).shapes);
      for (;;) {
        const name = Object.keys(mine).find((each) => !clash[each]);
        if (!name || closed) break;
        const sent = mine[name];
        try {
          const { hand } = await save(name, {
            revision: revision(name),
            shape: same(sent, REST) ? null : only_shape(sent),
          });
          if (hand) saved[name] = hand;
          else delete saved[name];
          // changed again meanwhile: that is still to be saved
          if (mine[name] === sent) delete mine[name];
          else if (has(name))
            mine[name] = { ...mine[name], base: revision(name) };
          keep(mine);
        } catch (error) {
          if (error.message !== "file_conflict") throw error;
          take((await load()).shapes);
        }
      }
      failed = false;
    } catch (error) {
      console.warn("Hand shapes are not saved yet.", error);
      failed = true;
      in_time(AGAIN);
    } finally {
      busy = false;
      tell();
    }
  }
  return {
    state,
    shape,
    listen(hear) {
      listener = hear;
      return () => {
        listener = null;
      };
    },
    start: () => {
      closed = false;
      return run();
    },
    change(name, next) {
      const base = has(name)
        ? mine[name].base
        : saved
          ? revision(name)
          : undefined;
      mine = {
        ...mine,
        [name]: { ...rounded(next), ...(base === undefined ? {} : { base }) },
      };
      keep(mine);
      in_time(SOON);
      tell();
    },
    /** After somebody else's change: whether one's own is kept. */
    settle(name, own) {
      if (own) mine[name] = { ...mine[name], base: revision(name) };
      else delete mine[name];
      delete clash[name];
      keep(mine);
      in_time(0);
      tell();
    },
    close() {
      closed = true;
      never(timer);
    },
  };
}
