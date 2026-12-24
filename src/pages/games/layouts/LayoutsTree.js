import { label_of_old } from "@fracto/sdk/game/RoomCodes.js";

// Tree of plan layouts: Torch / World (one ring of the torch room) / Emblem.
//
// A torch stands for a torch room; its worlds are the torch number and its octaves, one
// ring each; a ring's emblems are listed in their order of access. Selection keys:
//   torch:<torch>            the whole torch room
//   ring:<torch>/<number>    one world's ring
//   emblem:<torch>/<number>/<label>   one emblem

export const torch_key = (torch) => `torch:${torch}`;
export const ring_key = (torch, number) => `ring:${torch}/${number}`;
export const emblem_key = (torch, number, label) =>
  `emblem:${torch}/${number}/${label}`;

const by_order = (emblems) =>
  [...emblems].sort((left, right) => left.order - right.order);

export const emblem_title = (emblem) =>
  `${emblem.order}. ${emblem.code} ${emblem.name}`;

// `labels` holds the display words: { torch, world }. `layouts` is WORLD_LAYOUTS.
export function build_layouts_tree(layouts, labels) {
  return layouts.map((layout) => ({
    key: torch_key(layout.world),
    title: `${labels.torch} ${layout.world}`,
    isLeaf: false,
    children: layout.numbers.map((number) => {
      const ring = layout.rings.find((entry) => entry.number === number);
      return {
        key: ring_key(layout.world, number),
        title: `${labels.world} ${number}`,
        // Always a branch, so the control keeps the worlds together in number order
        // (it lists branches before leaves). World 1 has no ring, so nothing below it.
        isLeaf: false,
        children: by_order(ring?.emblems ?? []).map((emblem) => ({
          key: emblem_key(layout.world, number, emblem.label),
          title: emblem_title(emblem),
          isLeaf: true,
        })),
      };
    }),
  }));
}

export const DEFAULT_LAYOUT_SELECTION = torch_key(1);

/**
 * What a selection key points at: { kind, key, layout, number, ring, emblem }.
 * `kind` is "torch", "ring" or "emblem". A ring selection whose number has no ring (1,
 * the central disk) has `ring: null`. A key that names nothing in the layouts, or the
 * earlier `world:<n>` form, resolves as far as it can: to its torch, else to torch 1.
 * Labels remembered from before the room codes ("N1'") are understood.
 */
export function resolve_layout_selection(layouts, key) {
  const match = /^(torch|world|ring|emblem):(\d+)(?:\/(\d+))?(?:\/(.+))?$/.exec(
    String(key),
  );
  const layout =
    layouts.find((entry) => entry.world === Number(match?.[2])) ?? layouts[0];
  const torch = { kind: "torch", key: torch_key(layout.world), layout };
  if (!match || layout.world !== Number(match[2])) return torch;
  const number = Number(match[3]);
  if (match[1] === "torch" || match[1] === "world") return torch;
  if (!layout.numbers.includes(number)) return torch;
  const ring = layout.rings.find((entry) => entry.number === number) ?? null;
  const whole_ring = {
    kind: "ring",
    key: ring_key(layout.world, number),
    layout,
    number,
    ring,
  };
  if (match[1] === "ring") return whole_ring;
  const emblem = ring?.emblems.find(
    (entry) =>
      entry.label === match[4] || entry.label === label_of_old(match[4]),
  );
  if (!emblem) return whole_ring;
  return {
    ...whole_ring,
    kind: "emblem",
    key: emblem_key(layout.world, number, emblem.label),
    emblem,
  };
}

// The branches that must be open for a selection to be visible in the tree.
export function selection_ancestors(selection) {
  if (selection.kind === "torch") return [];
  const torch = torch_key(selection.layout.world);
  return selection.kind === "ring"
    ? [torch]
    : [torch, ring_key(selection.layout.world, selection.number)];
}

export const ring_emblems_in_order = (ring) => by_order(ring.emblems);

export const find_layout = (layouts, world) =>
  layouts.find((layout) => layout.world === world) ?? null;
