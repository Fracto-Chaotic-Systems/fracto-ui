import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AppText from "../../AppText.jsx";
import AppSettings from "../../AppSettings.jsx";
import { KEY_GAMES_POPULATION_SELECTION } from "../../settings/GamesSettings.jsx";
import { MainStyles as styles } from "../../styles/MainStyles.jsx";
import {
  KEY_GAMES_POPULATION_TITLE,
  POPULATION_TEXT,
} from "../../text/GamesText.jsx";
import { InventoryLayout } from "./InventoryStyles.jsx";
import { load_kit } from "./population/KitFile.js";
import {
  create_movement_library,
  kit_url,
  list_movements,
  load_population,
  save_review,
} from "./population/PopulationApi.js";
import { GeneControls } from "./population/PopulationControls.jsx";
import {
  change_gene,
  is_changed,
  place_name,
  review_counts,
  review_of,
  with_genes,
  worlds_of,
} from "./population/PopulationReview.js";
import { create_population_scene } from "./population/PopulationScene.js";
import {
  PopulationActions,
  PopulationCanvas,
  PopulationList,
  PopulationPanel,
  PopulationStage,
  PopulationToolbar,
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

/**
 * Every docent of the game, assembled in the browser from one shared kit, for
 * review and refinement: look, play movements, change characteristics, decide.
 */
export default function GamesPopulation() {
  const [data, set_data] = useState(null),
    [problem, set_problem] = useState(null),
    [selected, set_selected] = useState(null),
    [drafts, set_drafts] = useState({}),
    [filter, set_filter] = useState("all"),
    [family, set_family] = useState(false),
    [view, set_view] = useState("whole"),
    [movement, set_movement] = useState("idle"),
    [playing, set_playing] = useState(true),
    [status, set_status] = useState("loading"),
    [saving, set_saving] = useState(null);
  const host = useRef(null),
    scene = useRef(null);
  const library = useMemo(() => create_movement_library(SPECIES), []);

  useEffect(() => {
    let current = true;
    Promise.all([
      load_kit(kit_url(SPECIES)),
      load_population(SPECIES),
      list_movements(SPECIES),
    ]).then(
      ([kit, population, movements]) => {
        if (!current) return;
        const before = AppSettings.get(KEY_GAMES_POPULATION_SELECTION);
        set_data({ kit, population, movements });
        set_selected(
          (
            population.individuals.find(({ id }) => id === before) ??
            population.individuals[0]
          ).id,
        );
      },
      () => current && set_problem("load_failed"),
    );
    return () => {
      current = false;
    };
  }, []);

  const select = useCallback((id) => {
    AppSettings.on_settings_changed({ [KEY_GAMES_POPULATION_SELECTION]: id });
    set_selected(id);
    set_saving(null);
  }, []);

  const { kit, population } = data ?? {};
  useEffect(() => {
    if (!kit || !host.current) return undefined;
    try {
      scene.current = create_population_scene(host.current, {
        kit,
        file_url: kit_url(SPECIES),
        label: text("view"),
        on_status: set_status,
        on_pick: (id) => {
          select(id);
          set_family(false);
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
  }, [kit, select]);

  const person = population?.individuals.find(({ id }) => id === selected),
    saved = population && person ? review_of(population, person.id) : null,
    review = drafts[selected] ?? saved,
    changed = !!review && is_changed(review, saved);

  // -- who is on stage
  const world = person?.world;
  useEffect(() => {
    if (!population || !person) return undefined;
    const people = family
      ? population.individuals.filter((item) => item.world === world)
      : [person];
    const timer = setTimeout(
      () =>
        scene.current?.show(
          people.map((item) =>
            with_genes(item, drafts[item.id] ?? review_of(population, item.id)),
          ),
          { family },
        ),
      DRAFT_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [population, person, world, family, drafts]);
  useEffect(() => {
    if (!kit) return undefined;
    const timer = setTimeout(
      () => scene.current?.look(view),
      DRAFT_DELAY_MS + 10,
    );
    return () => clearTimeout(timer);
  }, [kit, view, family, selected, world]);
  useEffect(() => {
    if (!kit) return undefined;
    let current = true;
    if (!movement) scene.current?.play(null);
    else
      library(movement).then(
        (item) => current && scene.current?.play(item),
        () => current && set_status("movement_failed"),
      );
    return () => {
      current = false;
    };
  }, [kit, movement, library]);
  useEffect(() => {
    scene.current?.set_playing(playing);
  }, [kit, playing]);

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
  return (
    <InventoryLayout style={{ maxWidth: "none" }}>
      <styles.SectionTitle>
        {AppText.get(KEY_GAMES_POPULATION_TITLE)}
      </styles.SectionTitle>
      {problem && <p role="alert">{text(problem)}</p>}
      {!data && !problem && <p role="status">{text("loading")}</p>}
      {data && person && (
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
            {worlds_of(population, filter).map((group) => (
              <details
                key={group.world}
                open={group.world === world || undefined}
              >
                <summary>
                  {fill("world", {
                    world: group.world,
                    count: group.people.length,
                  })}
                </summary>
                {group.people.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={item.id === selected}
                    onClick={() => {
                      select(item.id);
                      set_family(false);
                    }}
                  >
                    <VerdictMark
                      $verdict={review_of(population, item.id).verdict}
                      title={text(
                        `verdict_${review_of(population, item.id).verdict ?? "open"}`,
                      )}
                    />
                    {place_name(item)}
                    {drafts[item.id] ? " *" : ""}
                    {item.presides && <small>{text("presides")}</small>}
                  </button>
                ))}
              </details>
            ))}
          </PopulationList>
          <PopulationStage>
            <PopulationToolbar>
              <label>
                {text("movement")}{" "}
                <select
                  value={movement}
                  onChange={(event) => set_movement(event.target.value)}
                >
                  <option value="">{text("rest")}</option>
                  {data.movements.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={playing}
                  onChange={(event) => set_playing(event.target.checked)}
                />{" "}
                {text("play")}
              </label>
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
              <label>
                <input
                  type="checkbox"
                  checked={family}
                  onChange={(event) => set_family(event.target.checked)}
                />{" "}
                {fill("family", { world })}
              </label>
            </PopulationToolbar>
            <PopulationCanvas ref={host}>
              {status !== "ready" && <p role="status">{text(status)}</p>}
              {status === "ready" && family && <p>{text("family_help")}</p>}
            </PopulationCanvas>
          </PopulationStage>
          <PopulationPanel aria-label={text("review")}>
            <h2>{place_name(person)}</h2>
            <div>
              {fill("place", {
                world,
                number: person.place.number,
                kind: person.place.kind,
                bailiwick: person.place.bailiwick,
              })}
            </div>
            <PopulationActions role="group" aria-label={text("verdict")}>
              {["approved", "revise"].map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={review.verdict === name}
                  onClick={() =>
                    edit({
                      ...review,
                      verdict: review.verdict === name ? null : name,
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
          </PopulationPanel>
        </PopulationWorkspace>
      )}
    </InventoryLayout>
  );
}
