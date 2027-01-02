import { open_expressions } from "./KitExpressions.js";
import { stack_movements } from "./KitLayers.js";
import { open_movement } from "./KitMovement.js";
import { resolve_signs } from "../pose/Cascade.js";
import { prepare_script } from "./KitScript.js";

// Character populations on the asset service, through the UI's catalog proxy.
const ERRORS = new Set([
  "file_conflict",
  "invalid_population_edit",
  "population_not_found",
]);
const root = (species, base = import.meta.env.BASE_URL) =>
  `${base}api/asset/environment-catalog/populations/${encodeURIComponent(species)}`;

async function send(request, url, init) {
  const response = await request(url, {
    credentials: "include",
    signal: AbortSignal.timeout(30000),
    ...init,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(ERRORS.has(body.error) ? body.error : "population_failed");
  return body;
}

export const kit_url = (species, base) => (file) =>
  `${root(species, base)}/kit/${file}`;

export const load_population = (species, request = fetch, base) =>
  send(request, root(species, base), { cache: "no-store" });

/** A list of names and how they are grouped: { names, groups: [{ title, names }] }. */
const listed = (kind, { [kind]: names, groups = [] }) => ({
  names,
  groups: groups.map(({ title, [kind]: own }) => ({ title, names: own })),
});

/** With `under`: what a movement that is a layer can be laid over; `postures`: what can lie between the two; `manners`: what says how a sign is meant. */
export const list_movements = async (species, request = fetch, base) => {
  const index = await send(
    request,
    `${root(species, base)}/movements/index.json`,
  );
  return {
    ...listed("movements", index),
    under: index.under ?? [],
    postures: index.postures ?? [],
    manners: index.manners ?? [],
  };
};

/** The species' scripts; null, where the service does not serve them (yet). */
export const list_scripts = (species, request = fetch, base) =>
  send(request, `${root(species, base)}/scripts/index.json`).then(
    (index) => listed("scripts", index),
    () => null,
  );

/** A script ready to play, with the movements, signs and scripts it names. `libraries`: { movement, sign }. */
export const load_script = (species, name, libraries, request = fetch, base) =>
  prepare_script(name, {
    ...libraries,
    script: (each) =>
      send(
        request,
        `${root(species, base)}/scripts/${encodeURIComponent(each)}.json`,
      ),
  });

/** One movement, `library(name, under)`, fetched the first time it is asked for. `under`: what it lies on, if it is a layer, or a list of that (KitLayers.js). */
export function create_movement_library(species, request = fetch, base) {
  const known = new Map();
  const once = (name, open) => {
    if (!known.has(name)) {
      const loading = send(
        request,
        `${root(species, base)}/movements/${encodeURIComponent(name)}.json`,
      ).then(open);
      loading.catch(() => known.delete(name)); // so that it can be tried again
      known.set(name, loading);
    }
    return known.get(name);
  };
  // what the faces of all movements look like is in one file, beside them
  return stack_movements((name) =>
    once(name, async (doc) =>
      open_movement(
        doc,
        doc.expressions ? await once("expressions", open_expressions) : null,
      ),
    ),
  );
}

/** Every expression of the face by name, each as [[value, amount]]. */
export const load_expressions = (species, request = fetch, base) =>
  send(request, `${root(species, base)}/movements/expressions.json`).then(
    open_expressions,
  );

/** The vocabulary of signs, by id: { signs }. */
export const load_signs = (species, request = fetch, base) =>
  send(request, `${root(species, base)}/signs`, { cache: "no-store" });

/** What is still open among them: { open: [{ id, why: "idea" | "draft" | "changed", parts }] }. */
export const load_open_signs = (species, request = fetch, base) =>
  send(request, `${root(species, base)}/open-signs`, { cache: "no-store" });

export const save_sign = (
  species,
  id,
  { revision, shape },
  request = fetch,
  base,
) =>
  send(request, `${root(species, base)}/signs/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ revision, shape }),
  });

/** Shapes of the hand that were made in the app, by name: { shapes }. */
export const load_hands = (species, request = fetch, base) =>
  send(request, `${root(species, base)}/hands`, { cache: "no-store" });

export const save_hand = (
  species,
  name,
  { revision, shape },
  request = fetch,
  base,
) =>
  send(request, `${root(species, base)}/hands/${encodeURIComponent(name)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ revision, shape }),
  });

export const save_review = (
  species,
  id,
  { revision, genes, verdict, note },
  request = fetch,
  base,
) =>
  send(
    request,
    `${root(species, base)}/individuals/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ revision, genes, verdict, note }),
    },
  );

/**
 * The signs that docents can play, and what they are made of: { signs, letters, expressions }; null where the service does not serve
 * them, and then a page does without signs.
 */
export const load_vocabulary = (species, request = fetch, base) =>
  Promise.all([
    load_signs(species, request, base),
    load_hands(species, request, base),
    load_expressions(species, request, base),
  ]).then(
    ([{ signs }, { shapes }, expressions]) => ({
      signs: resolve_signs(signs),
      letters: shapes,
      expressions,
    }),
    () => null,
  );
