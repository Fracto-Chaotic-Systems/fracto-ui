import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AppText from "../../AppText.jsx";
import AppSettings from "../../AppSettings.jsx";
import {
  KEY_GAMES_POPULATION_DETAIL,
  KEY_GAMES_POPULATION_EFFECTS,
  KEY_GAMES_POPULATION_SELECTION,
  KEY_GAMES_POPULATION_TREE_STATE,
} from "../../settings/GamesSettings.jsx";
import { MainStyles as styles } from "../../styles/MainStyles.jsx";
import {
  KEY_GAMES_POPULATION_TITLE,
  POPULATION_TEXT,
} from "../../text/GamesText.jsx";
import CoolTabs from "../../utils/ui/CoolTabs.jsx";
import CoolTree from "../../utils/ui/CoolTree.jsx";
import { InventoryLayout } from "./InventoryStyles.jsx";
import { ARRIVAL_MOVEMENT } from "./pedestal/Arrival.js";
import { load_kit } from "./population/KitFile.js";
import { ground_of } from "./population/KitLayers.js";
import {
  create_movement_library,
  kit_url,
  list_movements,
  list_scripts,
  load_population,
  load_script,
  load_vocabulary,
  save_review,
} from "./population/PopulationApi.js";
import {
  SIGN,
  act_label,
  sign_groups,
  without_signs,
} from "./population/PopulationActs.js";
import { create_sign_library } from "./pose/SignMovement.js";
import {
  ActControls,
  EffectControls,
  GeneControls,
} from "./population/PopulationControls.jsx";
import { changed_effects } from "./population/PopulationEffects.js";
import {
  change_gene,
  is_changed,
  place_name,
  review_counts,
  review_of,
  with_genes,
} from "./population/PopulationReview.js";
import { create_population_scene } from "./population/PopulationScene.js";
import {
  build_population_tree,
  population_ancestors,
  resolve_population_selection,
} from "./population/PopulationTree.js";
import {
  PopulationActions,
  PopulationCanvas,
  PopulationList,
  PopulationPanel,
  PopulationStage,
  PopulationSteps,
  PopulationTab,
  PopulationTabs,
  PopulationToolbar,
  PopulationTreePane,
  PopulationWorkspace,
  VerdictMark,
} from "./population/PopulationStyles.jsx";

const SPECIES = "docent";
const text = (key) => AppText.get(POPULATION_TEXT[key]);
const fill = (key, values) =>
  Object.entries(values).reduce(
    (line, [name, value]) => line.replace(`{${name}}`, value),
    text(key),
  );
const DRAFT_DELAY_MS = 60;
const BUDGETS = [250000, 500000, 1000000, 2000000]; // triangles; or "auto", or "full"
const budget_of = (choice) => Number(choice) || choice;
const NONE = [];
const SCRIPT = "script:"; // what is chosen to play: "hop", or "script:intro"
const TABS = ["motion", "script", "effects", "design"];

/**
 * Every docent of the game, assembled in the browser from one shared kit, for
 * review and refinement: look, change characteristics, decide, and tell them to do things.
 * The tabs of the right panel are for that: motion, script, effects (light), design (their attributes). The tree is Torch / World / docent; a folder shows its whole team together.
 */
export default function GamesPopulation() {
  const [data, set_data] = useState(null),
    [problem, set_problem] = useState(null),
    [selected, set_selected] = useState(null),
    [drafts, set_drafts] = useState({}),
    [filter, set_filter] = useState("all"),
    [expanded, set_expanded_keys] = useState(
      () => AppSettings.get(KEY_GAMES_POPULATION_TREE_STATE)?.expanded ?? [],
    ),
    [view, set_view] = useState("whole"),
    [tab, set_tab] = useState(0),
    [act, set_act] = useState({ movement: "idle" }), // a new object starts it again
    [playing, set_playing] = useState(true),
    [detail, set_detail] = useState(
      () => AppSettings.get(KEY_GAMES_POPULATION_DETAIL) ?? "auto",
    ),
    [effects, set_effects] = useState(() =>
      changed_effects(AppSettings.get(KEY_GAMES_POPULATION_EFFECTS)),
    ),
    [script, set_script] = useState(null), // the one that plays
    [step, set_step] = useState(null),
    [under, set_under] = useState("idle"), // what a layer, such as a greeting, lies on
    [manner, set_manner] = useState(""), // how a sign is meant, such as with delight
    [posture, set_posture] = useState(""), // what lies between the two, such as a turned torso
    [lies_on, set_lies_on] = useState(null), // and what the one that plays does; null: it is none
    [status, set_status] = useState("loading"),
    [saving, set_saving] = useState(null);
  const { movement } = act,
    postures = data?.movements.postures ?? NONE;
  const host = useRef(null),
    drawn = useRef(null), // where the count of triangles is written, twice a second
    scene = useRef(null);
  const library = useMemo(() => create_movement_library(SPECIES), []);

  useEffect(() => {
    let current = true;
    Promise.all([
      load_kit(kit_url(SPECIES)),
      load_population(SPECIES),
      list_movements(SPECIES),
      list_scripts(SPECIES),
      library(ARRIVAL_MOVEMENT).catch(() => null), // how a docent lands
      library("idle").catch(() => null), // and stands
      load_vocabulary(SPECIES),
    ]).then(
      ([kit, population, movements, scripts, landing, resting, vocabulary]) => {
        if (!current) return;
        const before = resolve_population_selection(
          population,
          AppSettings.get(KEY_GAMES_POPULATION_SELECTION),
        );
        const signs = vocabulary?.signs ?? {};
        set_data({
          kit,
          population,
          movements: without_signs(movements, signs),
          signs: sign_groups(signs, text("signs")),
          sign: create_sign_library({
            kit,
            person: population.individuals[0],
            library,
            vocabulary,
          }),
          scripts,
          landing,
          resting,
        });
        set_selected(before.key);
        set_expanded_keys((open) => [
          ...new Set([...open, ...population_ancestors(before)]),
        ]);
      },
      () => current && set_problem("load_failed"),
    );
    return () => {
      current = false;
    };
  }, [library]);

  const select = useCallback((id) => {
    AppSettings.on_settings_changed({ [KEY_GAMES_POPULATION_SELECTION]: id });
    set_selected(id);
    set_saving(null);
  }, []);
  const set_expanded = (keys) => {
    set_expanded_keys(keys);
    AppSettings.on_settings_changed({
      [KEY_GAMES_POPULATION_TREE_STATE]: { expanded: keys },
    });
  };

  const { kit, population, landing, resting, sign } = data ?? {};
  useEffect(() => {
    if (!kit || !host.current) return undefined;
    try {
      scene.current = create_population_scene(host.current, {
        kit,
        file_url: kit_url(SPECIES),
        label: text("view"),
        landing,
        resting,
        on_status: set_status,
        on_pick: select,
        on_step: set_step,
        on_detail: ({ triangles, budget }) => {
          if (drawn.current)
            drawn.current.textContent = fill(
              budget ? "triangles_of" : "triangles",
              {
                count: triangles.toLocaleString(),
                budget: Math.round(budget ?? 0).toLocaleString(),
              },
            );
        },
      });
    } catch {
      queueMicrotask(() => set_problem("webgl_failed"));
      return undefined;
    }
    return () => {
      scene.current.dispose();
      scene.current = null;
    };
  }, [kit, landing, resting, select]);

  const selection = useMemo(
      () =>
        population ? resolve_population_selection(population, selected) : null,
      [population, selected],
    ),
    person = selection?.kind === "docent" ? selection.people[0] : null,
    family = !!selection && !person,
    saved = population && person ? review_of(population, person.id) : null,
    review = drafts[selected] ?? saved,
    changed = !!review && is_changed(review, saved);

  // -- who is on stage
  useEffect(() => {
    if (!population || !selection) return undefined;
    const timer = setTimeout(
      () =>
        scene.current?.show(
          selection.people.map((item) =>
            with_genes(item, drafts[item.id] ?? review_of(population, item.id)),
          ),
          { family },
        ),
      DRAFT_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [population, selection, family, drafts]);
  useEffect(() => {
    if (!kit) return undefined;
    const timer = setTimeout(
      () => scene.current?.look(view),
      DRAFT_DELAY_MS + 10,
    );
    return () => clearTimeout(timer);
  }, [kit, view, family, selected]);
  useEffect(() => {
    if (!kit) return undefined;
    let current = true;
    const { movement } = act;
    if (!movement) scene.current?.play(null);
    else if (movement.startsWith(SCRIPT))
      load_script(SPECIES, movement.slice(SCRIPT.length), {
        movement: library,
        sign,
      }).then(
        (item) => {
          if (!current) return;
          set_script(item);
          scene.current?.perform(item);
        },
        (error) => {
          console.error(error);
          if (current) set_status("script_failed");
        },
      );
    else
      (movement.startsWith(SIGN)
        ? sign(movement.slice(SIGN.length), { under, manner: manner || null })
        : library(
            movement,
            posture && !postures.includes(movement) ? [under, posture] : under,
          )
      ).then(
        (item) => {
          if (!current) return;
          set_lies_on(
            movement.startsWith(SIGN) && manner
              ? null // the manner has a body of its own
              : item.base
                ? ground_of(item).name
                : (item.stands ?? null),
          );
          scene.current?.play(item);
        },
        (error) => {
          console.error(error);
          if (current) set_status("movement_failed");
        },
      );
    return () => {
      current = false;
      set_script(null);
      set_step(null);
      set_lies_on(null);
    };
  }, [kit, act, under, manner, posture, postures, library, sign]);
  useEffect(() => {
    scene.current?.set_playing(playing);
  }, [kit, playing]);
  useEffect(() => {
    scene.current?.set_budget(budget_of(detail));
  }, [kit, detail]);
  useEffect(() => {
    scene.current?.set_effects(effects);
  }, [kit, effects]);
  const change_effect = (name, value) => {
    const next = name ? changed_effects({ ...effects, [name]: value }) : {};
    set_effects(next);
    AppSettings.on_settings_changed({ [KEY_GAMES_POPULATION_EFFECTS]: next });
  };

  const choose = (name) => {
    set_act({ movement: name });
    set_playing(true);
    if (status.endsWith("_failed")) set_status("ready");
  };

  const edit = (next) =>
    set_drafts((current) => ({ ...current, [selected]: next }));
  const drop_draft = (id) =>
    set_drafts((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  const save = async () => {
    const id = selected;
    set_saving("saving");
    try {
      const result = await save_review(SPECIES, id, {
        ...review,
        revision: saved.revision,
      });
      set_data((current) => ({
        ...current,
        population: {
          ...current.population,
          edits: { ...current.population.edits, [id]: result.edit },
        },
      }));
      drop_draft(id);
      set_saving("saved");
    } catch (error) {
      set_saving(
        error.message === "file_conflict" ? "save_conflict" : "save_failed",
      );
    }
  };

  const counts = population && review_counts(population);
  const tree = useMemo(
    () =>
      population
        ? build_population_tree(
            population,
            { torch: text("torch"), world: text("world") },
            filter,
            (item) => {
              const verdict = review_of(population, item.id).verdict;
              return (
                <span>
                  <VerdictMark
                    $verdict={verdict}
                    title={text(`verdict_${verdict ?? "open"}`)}
                  />
                  {place_name(item)}
                  {drafts[item.id] ? " *" : ""}
                  {item.presides && <small>{text("presides")}</small>}
                </span>
              );
            },
          )
        : [],
    [population, filter, drafts],
  );
  const team_name =
    selection &&
    (selection.kind === "torch"
      ? `${text("torch")} ${selection.torch}`
      : `${text("world")} ${selection.number}`);
  return (
    <InventoryLayout style={{ maxWidth: "none" }}>
      <styles.SectionTitle>
        {AppText.get(KEY_GAMES_POPULATION_TITLE)}
      </styles.SectionTitle>
      {problem && <p role="alert">{text(problem)}</p>}
      {!data && !problem && <p role="status">{text("loading")}</p>}
      {data && selection && (
        <PopulationWorkspace>
          <PopulationList aria-label={text("list")}>
            <label>
              {text("show")}{" "}
              <select
                value={filter}
                onChange={(event) => set_filter(event.target.value)}
              >
                <option value="all">
                  {fill("show_all", { count: population.individuals.length })}
                </option>
                {["open", "approved", "revise"].map((name) => (
                  <option key={name} value={name}>
                    {fill(`show_${name}`, { count: counts[name] })}
                  </option>
                ))}
              </select>
            </label>
            <PopulationTreePane>
              <CoolTree
                tree_data={tree}
                tree_label={text("list")}
                selected_keys={[selection.key]}
                expanded_keys={expanded}
                on_expand={set_expanded}
                on_select={(keys) => keys[0] && select(keys[0])}
                show_live_description={false}
                root_leaf_margin_left_px={0}
                hide_single_root={false}
              />
            </PopulationTreePane>
          </PopulationList>
          <PopulationStage>
            <PopulationToolbar>
              <span role="status">
                {fill("now", {
                  name: movement
                    ? (data?.signs?.labels[movement] ??
                      act_label(movement.replace(SCRIPT, "")))
                    : text("rest"),
                })}
              </span>
              <label>
                <input
                  type="checkbox"
                  checked={playing}
                  onChange={(event) => set_playing(event.target.checked)}
                />{" "}
                {text("play")}
              </label>
              {movement.startsWith(SIGN) &&
                data?.movements.manners.length > 0 && (
                  <label>
                    {text("manner")}{" "}
                    <select
                      value={manner}
                      onChange={(event) => set_manner(event.target.value)}
                    >
                      <option value="">{text("manner_none")}</option>
                      {data?.movements.manners.map((name) => (
                        <option key={name} value={name}>
                          {act_label(name)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

              <label>
                {text("look")}{" "}
                <select
                  value={view}
                  disabled={family}
                  onChange={(event) => set_view(event.target.value)}
                >
                  <option value="whole">{text("look_whole")}</option>
                  <option value="head">{text("look_head")}</option>
                </select>
              </label>
              <label title={text("detail_help")}>
                {text("detail")}{" "}
                <select
                  value={detail}
                  onChange={(event) => {
                    set_detail(event.target.value);
                    AppSettings.on_settings_changed({
                      [KEY_GAMES_POPULATION_DETAIL]: event.target.value,
                    });
                  }}
                >
                  <option value="auto">{text("detail_auto")}</option>
                  {BUDGETS.map((count) => (
                    <option key={count} value={String(count)}>
                      {fill("triangles", { count: count.toLocaleString() })}
                    </option>
                  ))}
                  <option value="full">{text("detail_full")}</option>
                </select>{" "}
                <small ref={drawn} />
              </label>
              <button
                type="button"
                disabled={status === "assembling"}
                onClick={() => scene.current?.arrive()}
              >
                {text("arrive")}
              </button>
            </PopulationToolbar>
            {script && (
              <PopulationSteps
                aria-label={fill("steps", { name: script.name })}
              >
                {script.parts.map((part, i) => (
                  <li key={part.start}>
                    <button
                      type="button"
                      aria-current={i === step ? "step" : undefined}
                      title={text("step_help")}
                      onClick={() => scene.current?.go_to_step(i)}
                    >
                      {/* which script a step comes from, where one calls another */}
                      {[...part.path.slice(1), part.name]
                        .map(act_label)
                        .join(" / ")}
                    </button>
                  </li>
                ))}
              </PopulationSteps>
            )}
            <PopulationCanvas ref={host}>
              {status !== "ready" && <p role="status">{text(status)}</p>}
              {status === "ready" && family && <p>{text("team_help")}</p>}
            </PopulationCanvas>
          </PopulationStage>
          <PopulationPanel aria-label={text("review")}>
            {family ? (
              <h2>{fill("team", { name: team_name })}</h2>
            ) : (
              <>
                <h2>{place_name(person)}</h2>
                <div>
                  {fill("place", {
                    world: person.world,
                    number: person.place.number,
                    kind: person.place.kind,
                    bailiwick: person.place.bailiwick,
                  })}
                </div>
                {person.rank && (
                  <div>
                    {fill("rank", {
                      rank: person.rank,
                      count: population.individuals.filter(
                        ({ place }) => place.number === person.place.number,
                      ).length,
                    })}
                  </div>
                )}
              </>
            )}
            <PopulationTabs>
              <CoolTabs
                fill_height
                labels={TABS.map((name, i) => (
                  <button
                    key={name}
                    type="button"
                    role="tab"
                    aria-selected={i === tab}
                  >
                    {text(name)}
                  </button>
                ))}
                tab_index={tab}
                on_tab_select={set_tab}
                selected_content={
                  // all stay there, so that open groups are open when one comes back
                  <>
                    <PopulationTab hidden={tab !== 0}>
                      <ActControls
                        acts={data.movements}
                        chosen={movement}
                        on_choose={choose}
                        lead={[["", text("rest")]]}
                        first={data.signs ? [data.signs] : []}
                      />
                      {lies_on && data.movements.under.length > 0 && (
                        <label>
                          {text("under")}{" "}
                          <select
                            value={lies_on}
                            onChange={(event) => set_under(event.target.value)}
                          >
                            {data.movements.under.map((name) => (
                              <option key={name} value={name}>
                                {act_label(name)}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      {lies_on &&
                        postures.length > 0 &&
                        !movement.startsWith(SIGN) &&
                        !postures.includes(movement) && (
                          <label>
                            {text("posture")}{" "}
                            <select
                              value={posture}
                              onChange={(event) =>
                                set_posture(event.target.value)
                              }
                            >
                              <option value="">{text("posture_none")}</option>
                              {postures.map((name) => (
                                <option key={name} value={name}>
                                  {act_label(name)}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                    </PopulationTab>
                    <PopulationTab hidden={tab !== 1}>
                      {data.scripts ? (
                        <ActControls
                          acts={data.scripts}
                          chosen={
                            movement.startsWith(SCRIPT)
                              ? movement.slice(SCRIPT.length)
                              : null
                          }
                          on_choose={(name) => choose(SCRIPT + name)}
                        />
                      ) : (
                        <p>{text("scripts_missing")}</p>
                      )}
                    </PopulationTab>
                    <PopulationTab hidden={tab !== 2}>
                      <EffectControls
                        values={effects}
                        on_change={change_effect}
                      />
                    </PopulationTab>
                    <PopulationTab hidden={tab !== 3}>
                      {family ? (
                        <p>
                          {fill("team_counts", {
                            count: selection.people.length,
                            ...review_counts(population, selection.people),
                          })}
                        </p>
                      ) : (
                        <>
                          <PopulationActions
                            role="group"
                            aria-label={text("verdict")}
                          >
                            {["approved", "revise"].map((name) => (
                              <button
                                key={name}
                                type="button"
                                aria-pressed={review.verdict === name}
                                onClick={() =>
                                  edit({
                                    ...review,
                                    verdict:
                                      review.verdict === name ? null : name,
                                  })
                                }
                              >
                                {text(`verdict_${name}`)}
                              </button>
                            ))}
                          </PopulationActions>
                          <label>
                            {text("note")}
                            <textarea
                              rows={3}
                              maxLength={2000}
                              value={review.note}
                              onChange={(event) =>
                                edit({ ...review, note: event.target.value })
                              }
                            />
                          </label>
                          <PopulationActions>
                            <button
                              type="button"
                              disabled={!changed || saving === "saving"}
                              onClick={save}
                            >
                              {text("save")}
                            </button>
                            <button
                              type="button"
                              disabled={!changed}
                              onClick={() => drop_draft(selected)}
                            >
                              {text("undo")}
                            </button>
                            <button
                              type="button"
                              disabled={!Object.keys(review.genes).length}
                              onClick={() => edit({ ...review, genes: {} })}
                            >
                              {text("own_genes")}
                            </button>
                          </PopulationActions>
                          {saving && <p role="status">{text(saving)}</p>}
                          <GeneControls
                            kit={kit}
                            person={person}
                            review={review}
                            on_change={(name, value) =>
                              edit(change_gene(person, review, name, value))
                            }
                          />
                        </>
                      )}
                    </PopulationTab>
                  </>
                }
              />
            </PopulationTabs>
          </PopulationPanel>
        </PopulationWorkspace>
      )}
    </InventoryLayout>
  );
}
