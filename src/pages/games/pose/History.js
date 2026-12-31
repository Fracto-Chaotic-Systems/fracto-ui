/** Undo and redo without limit: { past, now, next }. */
export const begin = (now) => ({ past: [], now, next: [] });
/** `now` is another one; `coming`: only on the way, such as during a drag, and not a step to go back to. */
export const change = ({ past, now, next }, value, coming = false) =>
  coming
    ? { past, now: value, next }
    : { past: [...past, now], now: value, next: [] };
/** A drag that began at `from` has ended. */
export const settle = ({ past, now, next }, from) =>
  from === now ? { past, now, next } : { past: [...past, from], now, next: [] };
export const undo = ({ past, now, next }) =>
  past.length
    ? { past: past.slice(0, -1), now: past.at(-1), next: [now, ...next] }
    : { past, now, next };
export const redo = ({ past, now, next }) =>
  next.length
    ? { past: [...past, now], now: next[0], next: next.slice(1) }
    : { past, now, next };
