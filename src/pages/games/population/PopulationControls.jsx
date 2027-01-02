import { useState } from "react";
import AppText from "../../../AppText.jsx";
import { POPULATION_TEXT } from "../../../text/GamesText.jsx";
import { PreviewRange } from "../InventoryPreviewControls.jsx";
import { act_groups, act_label } from "./PopulationActs.js";
import {
  ActButton,
  ActInner,
  ActList,
  PopulationActions,
} from "./PopulationStyles.jsx";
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

const holds = ({ names, groups = [] }, name) =>
  names.includes(name) || groups.some((group) => holds(group, name));

function ActNames({ items, chosen, on_choose }) {
  return (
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
}
/** A group that folds, with its own names and the groups inside it. What is chosen can be seen from the beginning. */
function ActGroup({ group, labels = group.labels ?? {}, ...choice }) {
  const { title, names, groups = [] } = group,
    [open, set_open] = useState(() => holds(group, choice.chosen));
  return (
    <details
      open={open}
      onToggle={(event) => {
        if (event.target === event.currentTarget)
          set_open(event.currentTarget.open);
      }}
    >
      <summary>{title ?? text("unsorted")}</summary>
      {names.length > 0 && (
        <ActNames
          items={names.map((name) => [name, labels[name] ?? act_label(name)])}
          {...choice}
        />
      )}
      {groups.length > 0 && (
        <ActInner>
          {groups.map((inner) => (
            <ActGroup
              key={inner.title}
              group={inner}
              labels={labels}
              {...choice}
            />
          ))}
        </ActInner>
      )}
    </details>
  );
}

/**
 * Movements or scripts to choose from: each starts at once, and again when it is chosen again.
 * Their groups come with the species' lists, so a new one needs nothing here. Without groups
 * it is a plain list. `lead`: choices above them all, [name, label]; `first`: groups above the others, such as the signs.
 */
export function ActControls({
  acts,
  chosen,
  on_choose,
  lead = [],
  first = [],
}) {
  const groups = [...first, ...act_groups(acts)],
    choice = { chosen, on_choose };
  return (
    <>
      {lead.length > 0 && <ActNames items={lead} {...choice} />}
      {groups.length === 1 && !groups[0].title ? (
        <ActNames
          items={groups[0].names.map((name) => [name, act_label(name)])}
          {...choice}
        />
      ) : (
        groups.map((group) => (
          <ActGroup key={group.title ?? ""} group={group} {...choice} />
        ))
      )}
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
