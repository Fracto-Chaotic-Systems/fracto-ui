/**
 * The vocabulary of the docents' signs (root ADR-0043, game/ideas/I-0029): what an entry is, how it is kept, and how the many are
 * sorted. Pure. An entry is a meaning, not an English word. `pose` is null as long as nobody has made the sign (SignPose.js).
 */
import { tidy_pose } from "./Cascade.js";
import { create_drafts } from "./Drafts.js";
import { LEFT, SPOTS } from "./SignPose.js";

export const WEIGHTS = ["everyday", "weighty"]; // daily things are said briefly; what matters to them may be intricate
export const ORIGINS = ["asl", "variant", "borrowed", "docents"];
export const STATES = ["idea", "draft", "judged", "checked"];
const TEXTS = ["meaning", "group", "why", "reads", "context", "note"];

export const blank_sign = (meaning, group = "") => ({
  meaning,
  group,
  weight: "everyday",
  origin: { kind: "asl", from: "" },
  why: "",
  reads: "",
  context: "", // what else it can mean, and when
  note: "",
  state: "idea",
  credits: [],
  of: null, // the sign that it is a variant of; then `pose` holds only what is different (Cascade.js)
  pose: null,
});
const KEYS = Object.keys(blank_sign(""));

const numbers = (list) =>
  Array.isArray(list) && list.length === 3 && list.every(Number.isFinite);
const is_hand = (hand) =>
  typeof hand?.shape === "string" &&
  SPOTS.includes(hand.near) &&
  numbers(hand.arm) &&
  numbers(hand.wrist);
const is_pose = (pose) =>
  LEFT.includes(pose?.left) &&
  (pose.movement === null || typeof pose.movement === "string") &&
  Number.isFinite(pose.turned) &&
  Array.isArray(pose.positions) &&
  (pose.positions.length > 0 || pose.movement !== null) &&
  pose.positions.every(
    ({ at, r, l, head, trunk }, i, all) =>
      (i ? at > all[i - 1].at : at === 0) &&
      is_hand(r) &&
      (pose.left !== "own" || is_hand(l)) &&
      numbers(head) &&
      numbers(trunk),
  );
export const is_sign = (value) =>
  TEXTS.every((key) => typeof value?.[key] === "string") &&
  WEIGHTS.includes(value.weight) &&
  ORIGINS.includes(value.origin?.kind) &&
  STATES.includes(value.state) &&
  Array.isArray(value.credits) &&
  (value.of === null || typeof value.of === "string") &&
  (value.pose === null ||
    (value.of ? is_changes(value.pose) : is_pose(value.pose)));

/** What a variant changes (Cascade.js); the service looks at it more closely. */
const is_changes = (value) =>
  !!value &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  !Array.isArray(value.positions);
export const tidy_sign = (sign) => ({
  ...only_sign(sign),
  pose: sign.pose && (sign.of ? sign.pose : tidy_pose(sign.pose)),
});
const only_sign = (sign) =>
  Object.fromEntries(KEYS.map((key) => [key, sign[key]]));
const as_text = (sign) => JSON.stringify(tidy_sign(sign));

/** `removed`: an entry without a meaning is taken out of the vocabulary. */
const SIGN = {
  name: "sign",
  is: is_sign,
  is_blank: ({ meaning }) => !meaning.trim(),
  only: only_sign,
  tidy: tidy_sign,
  same: (a, b) => as_text(a) === as_text(b),
};
export const create_vocabulary = (options) =>
  create_drafts({ kind: SIGN, ...options });

/** A name for a new entry, from its meaning; another one if that is taken. */
export function sign_id(meaning, taken) {
  const plain =
    meaning
      .normalize("NFD")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^[^a-z]+|-+$/g, "")
      .slice(0, 56)
      .replace(/-+$/, "") || "sign";
  let id = plain;
  for (let i = 2; taken.includes(id); i++) id = `${plain}-${i}`;
  return id;
}

/** Variants stand below the sign they vary, if it is in the same list; `depth`: how far in. */
function beside_their_own(list) {
  const here = new Set(list.map(([id]) => id)),
    out = [],
    seen = new Set();
  const put = ([id, sign], depth) => {
    if (seen.has(id)) return;
    seen.add(id);
    out.push([id, sign, depth]);
    for (const each of list) if (each[1].of === id) put(each, depth + 1);
  };
  for (const each of list) if (!here.has(each[1].of)) put(each, 0);
  for (const each of list) put(each, 0);
  return out;
}
const fits = (sign, wanted) =>
  wanted.every((word) =>
    TEXTS.some((key) => sign[key].toLowerCase().includes(word)),
  );
/**
 * The vocabulary as a tree: [{ name, path, signs: [[id, sign, depth]], groups: [the same], count }]. A group is a path, "duties/the carpet".
 * `search`: words that an entry must have somewhere; `weight`, `state`, `origin`: only those.
 */
export function sorted_signs(signs, { search = "", ...only } = {}) {
  const wanted = search.toLowerCase().split(/\s+/).filter(Boolean),
    top = { groups: new Map(), signs: [], path: "", name: "" };
  for (const [id, sign] of Object.entries(signs)) {
    if (!fits(sign, wanted)) continue;
    if (only.weight && sign.weight !== only.weight) continue;
    if (only.state && sign.state !== only.state) continue;
    if (only.origin && sign.origin.kind !== only.origin) continue;
    let here = top;
    for (const name of sign.group
      .split("/")
      .map((part) => part.trim())
      .filter(Boolean)) {
      if (!here.groups.has(name))
        here.groups.set(name, {
          groups: new Map(),
          signs: [],
          path: here.path ? `${here.path}/${name}` : name,
          name,
        });
      here = here.groups.get(name);
    }
    here.signs.push([id, sign]);
  }
  const by_name = (a, b) => a.localeCompare(b, "en");
  const done = ({ groups, signs: own, path, name }) => {
    const inner = [...groups.values()]
      .sort((a, b) => by_name(a.name, b.name))
      .map(done);
    return {
      name,
      path,
      groups: inner,
      signs: beside_their_own(
        own.sort(([, a], [, b]) => by_name(a.meaning, b.meaning)),
      ),
      count: own.length + inner.reduce((sum, { count }) => sum + count, 0),
    };
  };
  return done(top);
}
export const groups_of = (signs) =>
  [...new Set(Object.values(signs).map(({ group }) => group))]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "en"));
