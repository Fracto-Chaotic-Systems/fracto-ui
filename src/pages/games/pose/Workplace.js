/** What a browser remembers of a place where one works: what was open, and how it was looked at. Pure; `useWorkplace.js` keeps it. */
const kind = (x) =>
  Array.isArray(x) ? "list" : x === null ? "none" : typeof x;

/**
 * What was kept, over how it is without: only what is known, and of the kind that it should be. `usual`: every value; one that is null may also be
 * a name or an object.
 */
export function remembered(kept, usual) {
  const out = { ...usual };
  for (const [name, value] of Object.entries(usual)) {
    const was = kept?.[name];
    if (was === undefined || was === null) continue;
    const fits =
      value === null
        ? ["string", "object"].includes(kind(was))
        : kind(was) === kind(value);
    if (fits) out[name] = was;
  }
  return out;
}

const place = (list) =>
  Array.isArray(list) && list.length === 3 && list.every(Number.isFinite);
/** A view that was kept: { look, at, to }; `at` and `to`, where the camera stands and looks, if it was turned by hand. */
export function view_of(kept, views) {
  if (!kept || !Object.hasOwn(views, kept.look ?? "")) return null;
  const { look, at, to } = kept;
  return place(at) && place(to) ? { look, at, to } : { look };
}
