import { useState } from "react";
import AppText from "../../../AppText.jsx";
import { POPULATION_TEXT } from "../../../text/GamesText.jsx";
import { PreviewRange } from "../InventoryPreviewControls.jsx";
import { act_groups, act_label } from "./PopulationActs.js";
import { ActButton, ActList, PopulationActions } from "./PopulationStyles.jsx";
import { EFFECT_GROUPS } from "./PopulationEffects.js";
import { gene_groups, gene_step } from "./PopulationReview.js";

const text = (key) => AppText.get(POPULATION_TEXT[key]);
const shown = (value) => Math.round(value * 1e4) / 1e4;

/** One characteristic or effect: a slider or a choice, with a way back to `own`, its original value. */
function SettingControl({ gene, value, own, on_change }) {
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
        step={gene.step ?? gene_step(gene.range)}
        suffix={gene.suffix}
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

/** Sliders and choices in collapsible groups: [{ title, items }]. `values`: only what is changed. */
function SettingGroups({ groups, values, own_of, on_change, open_first }) {
  const [open, set_open] = useState(() =>
    open_first ? { [groups[0].title]: true } : {},
  );
  return groups.map(({ title, items }) => {
    const changed = items.filter((item) => item.name in values).length;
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
          items.map((item) => {
            const own = own_of(item);
            return (
              <SettingControl
                key={item.name}
                gene={item}
                own={own}
                value={values[item.name] ?? own}
                on_change={on_change}
              />
            );
          })}
      </details>
    );
  });
}

/**
 * Every characteristic the kit knows. Nothing here names a particular
 * characteristic: a new one appears by itself.
 */
export function GeneControls({ kit, person, review, on_change }) {
  return (
    <SettingGroups
      groups={gene_groups(kit).map(({ title, genes }) => ({
        title,
        items: genes,
      }))}
      values={review.genes}
      own_of={(gene) => person.genes[gene.name] ?? gene.value}
      on_change={on_change}
    />
  );
}

/** Effects on the whole picture. `on_change(name, value)`; undefined is as usual, and without a name all are. */
export function EffectControls({ values, on_change }) {
  return (
    <>
      <SettingGroups
        open_first
        groups={EFFECT_GROUPS.map(({ title, effects }) => ({
          title: text(`effect_${title}`),
          items: effects.map((effect) => ({
            ...effect,
            label: text(`effect_${effect.name}`),
          })),
        }))}
        values={values}
        own_of={(effect) => effect.value}
        on_change={on_change}
      />
      <PopulationActions>
        <button
          type="button"
          disabled={!Object.keys(values).length}
          onClick={() => on_change()}
        >
          {text("effects_reset")}
        </button>
      </PopulationActions>
    </>
  );
}
