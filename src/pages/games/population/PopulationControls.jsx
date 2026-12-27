import { useState } from "react";
import AppText from "../../../AppText.jsx";
import { POPULATION_TEXT } from "../../../text/GamesText.jsx";
import { PreviewRange } from "../InventoryPreviewControls.jsx";
import { act_groups, act_label } from "./PopulationActs.js";
import { ActButton, ActList } from "./PopulationStyles.jsx";
import { gene_groups, gene_step } from "./PopulationReview.js";

const text = (key) => AppText.get(POPULATION_TEXT[key]);
const shown = (value) => Math.round(value * 1e4) / 1e4;

/** One characteristic: a slider or a choice, with a way back to the docent's own. */
function GeneControl({ gene, value, own, on_change }) {
  const changed = value !== own,
    back = changed && (
      <button
        type="button"
        onClick={() => on_change(gene.name, undefined)}
        title={text("gene_reset")}
        aria-label={`${text("gene_reset")}: ${gene.label}`}
      >
        ↺
      </button>
    );
  if (gene.choices)
    return (
      <div>
        <label>
          {gene.label}{" "}
          <select
            value={String(value)}
            onChange={(event) =>
              on_change(
                gene.name,
                gene.choices.find(
                  (item) => String(item) === event.target.value,
                ),
              )
            }
          >
            {gene.choices.map((item) => (
              <option key={item} value={String(item)}>
                {String(item)}
              </option>
            ))}
          </select>
        </label>
        {back}
      </div>
    );
  return (
    <div>
      <PreviewRange
        label={gene.label}
        value={shown(value)}
        min={gene.range[0]}
        max={gene.range[1]}
        step={gene_step(gene.range)}
        on_change={(next) => on_change(gene.name, next)}
      />
      {back}
    </div>
  );
}

/**
 * Movements or scripts to choose from: each starts at once, and again when it is chosen again.
 * Their groups come with the species' lists, so a new one needs nothing here. Without groups
 * it is a plain list. `lead`: choices above them all, [name, label].
 */
export function ActControls({ acts, chosen, on_choose, lead = [] }) {
  const groups = act_groups(acts),
    [open, set_open] = useState(() => ({
      [groups.findIndex(({ names }) => names.includes(chosen))]: true,
    }));
  const list = (items) => (
    <ActList>
      {items.map(([name, label]) => (
        <li key={name}>
          <ActButton
            type="button"
            aria-pressed={name === chosen}
            onClick={() => on_choose(name)}
          >
            {label}
          </ActButton>
        </li>
      ))}
    </ActList>
  );
  const named = (names) => list(names.map((name) => [name, act_label(name)]));
  return (
    <>
      {lead.length > 0 && list(lead)}
      {groups.length === 1 && !groups[0].title
        ? named(groups[0].names)
        : groups.map(({ title, names }, i) => (
            <details
              key={title ?? ""}
              open={!!open[i]}
              onToggle={(event) => {
                const value = event.currentTarget.open;
                set_open((current) => ({ ...current, [i]: value }));
              }}
            >
              <summary>{title ?? text("unsorted")}</summary>
              {named(names)}
            </details>
          ))}
    </>
  );
}

/**
 * Every characteristic the kit knows, in collapsible groups. Nothing here names
 * a particular characteristic: a new one appears by itself.
 */
export function GeneControls({ kit, person, review, on_change }) {
  const [open, set_open] = useState({});
  return gene_groups(kit).map(({ title, genes }) => {
    const changed = genes.filter((gene) => gene.name in review.genes).length;
    return (
      <details
        key={title}
        open={!!open[title]}
        onToggle={(event) => {
          const value = event.currentTarget.open;
          set_open((current) => ({ ...current, [title]: value }));
        }}
      >
        <summary>
          {title}
          {changed > 0 &&
            ` ${text("changed_count").replace("{count}", changed)}`}
        </summary>
        {open[title] &&
          genes.map((gene) => {
            const own = person.genes[gene.name] ?? gene.value;
            return (
              <GeneControl
                key={gene.name}
                gene={gene}
                own={own}
                value={review.genes[gene.name] ?? own}
                on_change={on_change}
              />
            );
          })}
      </details>
    );
  });
}
