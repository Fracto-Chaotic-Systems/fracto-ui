import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import AppText from "../../AppText.jsx";
import { INVENTORY_TEXT } from "../../text/GamesText.jsx";
import {
  EXPRESSION_FAMILIES,
  expression_influences,
} from "@fracto/sdk/FractoExpressionCatalog.js";
import { InventoryViewport } from "./InventoryStyles.jsx";
import { PreviewRange } from "./InventoryPreviewControls.jsx";
import { FaceShapeControls } from "./InventoryRigControls.jsx";
import { family_face_shapes } from "./RigGroups.js";
import { fetch_inventory_assets } from "./InventoryAssetRequest.js";
import { create_expression_scene } from "./InventoryExpressionScene.js";
import {
  default_character,
  expression_draft,
  remember_character,
} from "./InventoryExpressionDraft.js";
import {
  create_expression,
  expression_revision,
  set_expression_thumbnail,
  update_expression,
} from "./InventoryExpressionApi.js";

const text = (key) => AppText.get(INVENTORY_TEXT[key]);
const MODEL_FORMATS = ["glb", "gltf"];

function useCharacters() {
  const [characters, set_characters] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch_inventory_assets(
      `${import.meta.env.BASE_URL}api/asset/environment-catalog?category=character`,
      { signal: controller.signal },
    )
      .then((assets) =>
        set_characters(
          assets.filter((item) => MODEL_FORMATS.includes(item.format)),
        ),
      )
      .catch((error) => {
        if (error.name !== "AbortError") set_characters([]);
      });
    return () => controller.abort();
  }, []);
  return characters;
}

/**
 * Preview for expression records: the recipe applied to a character from the
 * characters catalog. The controls (character, intensity, face controls, save,
 * save as variant, thumbnail) render into `controls_host`.
 */
export default function InventoryExpressionPreview({
  asset,
  retry,
  on_status,
  controls_host,
  on_changed,
}) {
  const host = useRef(null),
    scene = useRef(null);
  const characters = useCharacters();
  const [character_id, set_character_id] = useState(null);
  const character =
    characters?.find((item) => item.id === character_id) ||
    (characters ? default_character(characters) : null);
  // Edits belong to one version of one record; a reload starts from the saved recipe.
  const record_key = `${asset.id}:${JSON.stringify(asset.expression)}`;
  const [edit, set_edit] = useState(null);
  const current =
    edit?.key === record_key
      ? edit
      : {
          key: record_key,
          family: asset.expression?.family ?? "other",
          weights: asset.expression?.weights ?? {},
          variant_name: `${asset.name}, variant`,
        };
  const { family, weights, variant_name } = current;
  const change = (changes) => set_edit({ ...current, ...changes });
  const set_family = (value) => change({ family: value });
  const set_weights = (update) => change({ weights: update(weights) });
  const set_variant_name = (value) => change({ variant_name: value });
  const [intensity, set_intensity] = useState(1);
  const [status_message, set_status_message] = useState(null);
  const message =
    status_message?.id === asset.id ? status_message.text : null;
  const set_message = (value) =>
    set_status_message(value ? { id: asset.id, text: value } : null);
  const [busy, set_busy] = useState(false);
  const draft = useMemo(() => expression_draft(family, weights), [family, weights]);
  const changed =
    JSON.stringify(draft) !==
    JSON.stringify(asset.expression ?? expression_draft("neutral", {}));
  useEffect(() => {
    if (!characters) return on_status("expression_loading");
    if (!character) return on_status("expression_no_character");
    on_status("expression_loading");
    try {
      scene.current = create_expression_scene(host.current, {
        label: text("expression_view").replace("{character}", character.name),
        character,
        on_status,
      });
    } catch {
      on_status("expression_error");
    }
    return () => {
      scene.current?.dispose();
      scene.current = null;
    };
    // A new scene only for another character or a retry, not for each record.
  }, [characters, character, retry, on_status]);
  useEffect(() => {
    scene.current?.apply(expression_influences(draft, intensity));
  }, [draft, intensity, character, retry]);

  const run = async (operation) => {
    set_busy(true);
    set_message(text("expression_saving"));
    try {
      set_message(await operation());
    } catch (error) {
      set_message(
        text(
          error.message === "file_conflict"
            ? "expression_conflict"
            : error.message === "invalid_expression"
              ? "expression_invalid"
              : "expression_failed",
        ),
      );
      if (error.message === "file_conflict") on_changed?.(asset.id);
    } finally {
      set_busy(false);
    }
  };
  const save = () =>
    run(async () => {
      const revision = await expression_revision(asset.id);
      await update_expression(asset.id, revision, draft);
      await on_changed?.(asset.id);
      return text("expression_saved");
    });
  const save_variant = () =>
    run(async () => {
      const result = await create_expression({
        name: variant_name.trim(),
        expression: draft,
        folder_path: asset.folder_path || "",
        parent_id: asset.id,
      });
      await on_changed?.(result.id);
      return text(
        result.duplicate ? "expression_variant_duplicate" : "expression_variant_saved",
      ).replace("{id}", result.id);
    });
  const save_thumbnail = () =>
    run(async () => {
      const blob = await scene.current.snapshot();
      const revision = await expression_revision(asset.id);
      await set_expression_thumbnail(asset.id, revision, blob);
      await on_changed?.(asset.id);
      return text("expression_thumbnail_saved");
    });

  // The family chooses which face controls are offered. An empty recipe is saved
  // as neutral whatever is chosen here, so the choice itself is what is shown.
  const shown_family = family === "neutral" ? draft.family : family;
  const offered = family_face_shapes(shown_family, weights);
  const controls = (
    <>
      {characters?.length > 0 && (
        <label>
          {text("expression_character")}{" "}
          <select
            value={character?.id ?? ""}
            onChange={(event) => {
              remember_character(event.target.value);
              set_character_id(event.target.value);
            }}
          >
            {characters.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <PreviewRange
        label={text("expression_intensity")}
        value={intensity}
        min={0}
        max={1}
        step={0.05}
        on_change={set_intensity}
      />
      <label>
        {text("expression_family")}{" "}
        <select
          value={shown_family}
          disabled={busy}
          onChange={(event) => set_family(event.target.value)}
        >
          {EXPRESSION_FAMILIES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
      <fieldset disabled={busy}>
        <legend>{text("expression_weights")}</legend>
        {!Object.values(weights).some((value) => value > 0) && (
          <p>{text("expression_neutral")}</p>
        )}
        <FaceShapeControls
          key={`${record_key}:${shown_family}`}
          names={offered.names}
          weights={weights}
          on_change={(name, value) =>
            set_weights((current) => ({ ...current, [name]: value }))
          }
        />
        {offered.extra.length > 0 && <p>{text("expression_also_used")}</p>}
        {offered.extra.map((name) => (
          <div key={name}>
            <PreviewRange
              label={name}
              value={Math.round(weights[name] * 100) / 100}
              min={0.01}
              max={1}
              step={0.01}
              on_change={(value) =>
                set_weights((current) => ({ ...current, [name]: value }))
              }
            />
            <button
              aria-label={text("expression_remove").replace("{name}", name)}
              onClick={() =>
                set_weights((current) => ({ ...current, [name]: 0 }))
              }
            >
              ×
            </button>
          </div>
        ))}
      </fieldset>
      <button disabled={busy || !changed} onClick={save}>
        {text("expression_save")}
      </button>
      <label>
        {text("expression_variant_name")}{" "}
        <input
          value={variant_name}
          maxLength={255}
          disabled={busy}
          onChange={(event) => set_variant_name(event.target.value)}
        />
      </label>
      <button
        disabled={busy || !variant_name.trim()}
        onClick={save_variant}
      >
        {text("expression_save_variant")}
      </button>
      <button
        disabled={busy || changed || !character}
        onClick={save_thumbnail}
      >
        {text("expression_thumbnail")}
      </button>
      {message && <p role="status">{message}</p>}
    </>
  );
  return (
    <>
      <InventoryViewport ref={host} key={`${character?.id}:${retry}`} />
      {controls_host && createPortal(controls, controls_host)}
    </>
  );
}

/** The recipe of an expression, for its catalog panel's metadata tab. */
export function InventoryExpressionNotes({ asset, assets = [] }) {
  const expression = asset.expression;
  if (!expression) return null;
  const parent = asset.parent_id
    ? assets.find((item) => item.id === asset.parent_id)
    : null;
  const names = Object.keys(expression.weights);
  return (
    <div>
      <p>
        {text("expression_family")}: {expression.family}
      </p>
      {asset.parent_id && (
        <p>
          {text("expression_parent").replace(
            "{name}",
            parent?.name ?? asset.parent_id,
          )}
        </p>
      )}
      {names.length === 0 ? (
        <p>{text("expression_neutral")}</p>
      ) : (
        <table>
          <tbody>
            {names.map((name) => (
              <tr key={name}>
                <td>{name}</td>
                <td>{expression.weights[name]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** Toolbar form: a new expression (neutral, then adjusted on the page). */
export function InventoryExpressionNew({ selected_folder, on_created }) {
  const [name, set_name] = useState("");
  const [message, set_message] = useState(null);
  const [busy, set_busy] = useState(false);
  const folder =
    selected_folder && selected_folder !== "/" ? selected_folder : "";
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        set_busy(true);
        try {
          const result = await create_expression({
            name: name.trim(),
            folder_path: folder,
            expression: expression_draft("neutral", {}),
          });
          set_name("");
          set_message(
            result.duplicate
              ? text("expression_variant_duplicate").replace("{id}", result.id)
              : null,
          );
          await on_created(result.id);
        } catch (error) {
          set_message(
            text(
              error.message === "invalid_expression"
                ? "expression_invalid"
                : "expression_failed",
            ),
          );
        } finally {
          set_busy(false);
        }
      }}
    >
      <label>
        {text("expression_new_name")}{" "}
        <input
          value={name}
          maxLength={255}
          disabled={busy}
          onChange={(event) => set_name(event.target.value)}
        />
      </label>{" "}
      <button type="submit" disabled={busy || !name.trim()}>
        {text("expression_new")}
      </button>
      {message && <span role="status"> {message}</span>}
    </form>
  );
}
