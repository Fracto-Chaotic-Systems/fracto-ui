import InventorySelectionName from "./InventorySelectionName.jsx";
import {
  PreviewRange,
  PreviewAnimationToggle,
  PreviewScaleControls,
  PreviewLightingControls,
  PreviewFlameColor,
} from "./InventoryPreviewControls.jsx";
import TorchRoomDesign from "./torchroom/TorchRoomDesign.jsx";
import { layout_of } from "./torchroom/RoomStage.js";
import InventoryRigControls from "./InventoryRigControls.jsx";
import MaterialMetadataPanel from "./MaterialMetadataPanel.jsx";
import InventoryMediaPreview, {
  InventoryMediaFacts,
} from "./InventoryMediaPreview.jsx";
import InventoryMidiPreview, {
  InventoryMidiFile,
  InventoryMidiNotes,
} from "./InventoryMidiPreview.jsx";
import InventoryMidiImport from "./InventoryMidiImport.jsx";
import InventoryExpressionPreview, {
  InventoryExpressionNew,
  InventoryExpressionNotes,
} from "./InventoryExpressionPreview.jsx";
import { catalog_category_kind } from "@fracto/sdk/FractoEnvironmentCatalog.js";
import { inventory_root_label, is_inventory_root } from "./InventoryRoot.js";
import { useEffect, useRef, useState } from "react";
import AppText from "../../AppText.jsx";
import InventoryCatalogPanel from "./InventoryCatalogPanel.jsx";
import InventoryImport from "./InventoryImport.jsx";
import InventoryAssetTree from "./InventoryAssetTree.jsx";
import useInventoryAssets from "./useInventoryAssets.js";
import {
  INVENTORY_TEXT,
  INVENTORY_CATALOG_TEXT,
  TORCH_ROOM_TEXT,
} from "../../text/GamesText.jsx";
import {
  create_inventory_scene,
  DEFAULT_INVENTORY_PREVIEW,
} from "./InventoryScene.js";
import {
  InventoryLayout,
  InventoryToolbar,
  InventoryWorkspace,
  InventoryViewport,
  InventoryStatus,
  InventoryControls,
  InventoryCaption,
  InventoryPreviewPane,
  InventoryDetails,
  InventoryAssetList,
  InventoryContent,
} from "./InventoryStyles.jsx";

const text = (key) => AppText.get(INVENTORY_TEXT[key]);

function InventoryPreview({
  asset,
  options,
  reset,
  retry,
  on_status,
  on_info,
}) {
  const host = useRef(null),
    scene = useRef(null);
  useEffect(() => {
    try {
      scene.current = create_inventory_scene(host.current, {
        label: text("view"),
        asset,
        on_status,
        on_info,
      });
    } catch {
      on_status("error");
    }
    return () => {
      scene.current?.dispose();
      scene.current = null;
    };
  }, [asset, retry, on_status, on_info]);
  useEffect(() => {
    scene.current?.update(options);
  }, [asset, options, retry]);
  useEffect(() => {
    scene.current?.reset_camera();
  }, [reset]);
  return <InventoryViewport ref={host} />;
}

export default function GamesInventory({
  children,
  category,
  toolbar,
  empty_message,
  documents,
  documents_status,
  on_document_open,
  on_tree_changed,
  selected_document = null,
  selected_folder: folder_selection,
  on_folder_select,
  on_asset_select,
  content = null,
}) {
  const inventory = useInventoryAssets(category);
  const { asset } = inventory;
  // Every category shares the tree, folders, catalog panel and naming; only the
  // preview and its controls depend on whether records are 3D models or media.
  const kind = catalog_category_kind(category);
  const media = kind === "media",
    midi = kind === "midi",
    expression = kind === "expression",
    model = kind === "model";
  const [folders, set_folders] = useState([]);
  const [catalog_editing, set_catalog_editing] = useState(false);
  const [material_editing, set_material_editing] = useState(false);
  const [catalog_refresh, set_catalog_refresh] = useState(0);
  // Kept here so the catalog tab survives panel remounts after saves.
  const [catalog_tab, set_catalog_tab] = useState(0);
  // Folder selection may be owned by the page (components) or kept here (materials).
  const [own_folder, set_own_folder] = useState(null);
  const folder_controlled = folder_selection !== undefined;
  const selected_folder = folder_controlled ? folder_selection : own_folder;
  const set_selected_folder = folder_controlled
    ? on_folder_select
    : set_own_folder;
  const target = is_inventory_root(selected_folder)
    ? { kind: "root", path: "", label: inventory_root_label(category) }
    : selected_folder
      ? { kind: "folder", path: selected_folder, label: selected_folder }
      : asset
        ? {
            kind: "model",
            id: asset.id,
            label: asset.name,
            folder_path: asset.folder_path || "",
          }
        : null;
  const [options, set_options] = useState({ ...DEFAULT_INVENTORY_PREVIEW });
  const [status, set_status] = useState("loading");
  const [model_info, set_model_info] = useState(null);
  // MIDI player findings for the selected record, shown on its metadata tab; the
  // preview reports them whenever the player's findings change (including on
  // switching records, when the player is unloaded).
  const [playback_warnings, set_playback_warnings] = useState([]);
  const [conductor_tracks, set_conductor_tracks] = useState([]);
  // The right panel's spot for the MIDI track controls (zoom, fit, reset mix,
  // follow playhead), rendered there by the track viewer.
  const [midi_controls_host, set_midi_controls_host] = useState(null);
  const [midi_edit_host, set_midi_edit_host] = useState(null);
  const [midi_transport_host, set_midi_transport_host] = useState(null);
  const [expression_controls_host, set_expression_controls_host] =
    useState(null);
  // Torch rooms open in design mode, with their docents, or as the bare model.
  const [room_controls_host, set_room_controls_host] = useState(null);
  const [design_mode, set_design_mode] = useState(true);
  const torch_room = model && !!asset && !!layout_of(asset.id),
    designing = torch_room && design_mode;
  const [reset, set_reset] = useState(0),
    [retry, set_retry] = useState(0);
  const set_option = (key, value) =>
    set_options((current) => ({ ...current, [key]: value }));
  const range = (key, min, max, step, suffix) => (
    <PreviewRange
      label={text(key)}
      value={options[key]}
      min={min}
      max={max}
      step={step}
      suffix={suffix}
      on_change={(value) => set_option(key, value)}
    />
  );
  return (
    <InventoryLayout>
      {children}
      <InventoryToolbar>
        {toolbar ??
          (midi ? (
            <InventoryMidiImport
              selected_folder={selected_folder}
              on_imported={async (id) => {
                set_selected_folder(null);
                await inventory.reload(id);
                set_status("loading");
              }}
            />
          ) : media ? (
            <InventoryCaption>{text("media_add_help")}</InventoryCaption>
          ) : expression ? (
            <>
              <InventoryExpressionNew
                selected_folder={selected_folder}
                on_created={async (id) => {
                  set_selected_folder(null);
                  await inventory.reload(id);
                }}
              />
              <InventoryCaption>{text("expression_help")}</InventoryCaption>
            </>
          ) : (
            <InventoryImport
              category={category}
              on_imported={async (id) => {
                set_selected_folder(null);
                await inventory.reload(id);
                set_status("loading");
                set_options({ ...DEFAULT_INVENTORY_PREVIEW });
              }}
            />
          ))}
      </InventoryToolbar>
      <InventoryWorkspace>
        <InventoryAssetList aria-label={text("assets")}>
          {inventory.loading && <p role="status">{text("loading_assets")}</p>}
          {inventory.error && (
            <p role="alert">
              {text("assets_error")}{" "}
              <button onClick={() => inventory.reload()}>
                {text("retry")}
              </button>
            </p>
          )}
          {documents_status}
          <InventoryAssetTree
            category={category}
            documents={documents}
            on_document_open={on_document_open}
            on_folders={set_folders}
            selected_folder={selected_folder}
            on_folder_select={set_selected_folder}
            assets={inventory.assets}
            selected={content ? null : inventory.selected}
            selected_document={content ? selected_document : null}
            on_select={(id) => {
              on_asset_select?.(id);
              if (id === inventory.selected) return;
              inventory.select(id);
              set_status("loading");
              set_options({ ...DEFAULT_INVENTORY_PREVIEW });
            }}
          />
        </InventoryAssetList>
        {content ? (
          <InventoryContent>{content}</InventoryContent>
        ) : (
          <>
            {asset ? (
              <>
                <InventoryPreviewPane>
                  {midi ? (
                    <InventoryMidiPreview
                      asset={asset}
                      retry={retry}
                      on_status={set_status}
                      on_warnings={set_playback_warnings}
                      on_conductor_tracks={set_conductor_tracks}
                      controls_host={midi_controls_host}
                      edit_host={midi_edit_host}
                      transport_host={midi_transport_host}
                      on_changed={() => inventory.reload(asset.id)}
                    />
                  ) : media ? (
                    <InventoryMediaPreview
                      asset={asset}
                      retry={retry}
                      on_status={set_status}
                    />
                  ) : expression ? (
                    <InventoryExpressionPreview
                      asset={asset}
                      retry={retry}
                      on_status={set_status}
                      controls_host={expression_controls_host}
                      on_changed={(id) => inventory.reload(id)}
                    />
                  ) : designing ? (
                    <TorchRoomDesign
                      asset={asset}
                      retry={retry}
                      on_status={set_status}
                      controls_host={room_controls_host}
                    />
                  ) : (
                    <InventoryPreview
                      asset={asset}
                      options={options}
                      reset={reset}
                      retry={retry}
                      on_status={set_status}
                      on_info={set_model_info}
                    />
                  )}
                  {status !== "ready" && (
                    <InventoryStatus role="status">
                      {text(status)}{" "}
                      {[
                        "error",
                        "model_error",
                        "media_error",
                        "midi_error",
                        "expression_error",
                      ].includes(status) && (
                        <button
                          onClick={() => {
                            set_status("loading");
                            set_retry((value) => value + 1);
                          }}
                        >
                          {text("retry")}
                        </button>
                      )}
                    </InventoryStatus>
                  )}
                  <InventoryDetails
                    tabIndex={0}
                    role="region"
                    aria-label={AppText.get(INVENTORY_CATALOG_TEXT.title)}
                  >
                    {model && !designing && (
                      <InventoryCaption>
                        {text(options.reference ? "units" : "units_grid")}
                      </InventoryCaption>
                    )}
                    <InventoryCatalogPanel
                      key={`${asset.id}:${asset.name}:${asset.folder_path}:${catalog_refresh}`}
                      asset_id={asset.id}
                      editing_disabled={material_editing}
                      on_editing_change={set_catalog_editing}
                      on_saved={() => inventory.reload(asset.id)}
                      tab={catalog_tab}
                      on_tab={set_catalog_tab}
                      metadata={
                        expression ? (
                          <InventoryExpressionNotes
                            asset={asset}
                            assets={inventory.assets}
                          />
                        ) : midi ? (
                          <InventoryMidiNotes
                            asset={asset}
                            playback_warnings={playback_warnings}
                            conductor_tracks={conductor_tracks}
                          />
                        ) : (
                          category === "material" && (
                            <MaterialMetadataPanel
                              key={asset.id}
                              asset_id={asset.id}
                              read_only
                              disabled={catalog_editing}
                              on_editing_change={set_material_editing}
                              on_saved={() =>
                                set_catalog_refresh((value) => value + 1)
                              }
                            />
                          )
                        )
                      }
                    />
                  </InventoryDetails>
                </InventoryPreviewPane>
              </>
            ) : (
              <InventoryCaption>
                {inventory.loading
                  ? text("loading_assets")
                  : inventory.error
                    ? text("assets_error")
                    : (empty_message ?? text("empty_assets"))}
              </InventoryCaption>
            )}
            {target && (
              <InventoryControls aria-label={text("asset")}>
                <InventorySelectionName
                  key={
                    selected_folder
                      ? `folder:${selected_folder}`
                      : `model:${asset.id}`
                  }
                  target={target}
                  category={category}
                  folders={folders}
                  disabled={catalog_editing || material_editing}
                  on_folder_created={async () => {
                    await inventory.reload();
                    await on_tree_changed?.();
                  }}
                  on_changed={async (result) => {
                    if (target.kind === "folder")
                      set_selected_folder(result.target || null);
                    await inventory.reload();
                    await on_tree_changed?.();
                  }}
                />
                {asset && !selected_folder && media && (
                  <InventoryMediaFacts asset={asset} />
                )}
                {asset && !selected_folder && expression && (
                  <div ref={set_expression_controls_host} />
                )}
                {asset && !selected_folder && midi && (
                  <>
                    <div ref={set_midi_transport_host} />
                    <InventoryMidiFile asset={asset} />
                    <div ref={set_midi_edit_host} />
                    <div ref={set_midi_controls_host} />
                  </>
                )}
                {torch_room && !selected_folder && (
                  <label>
                    <input
                      type="checkbox"
                      checked={design_mode}
                      onChange={(event) => {
                        set_status("loading");
                        set_design_mode(event.target.checked);
                      }}
                    />{" "}
                    {AppText.get(TORCH_ROOM_TEXT.design_mode)}
                  </label>
                )}
                {designing && !selected_folder && (
                  <div ref={set_room_controls_host} />
                )}
                {asset && !selected_folder && model && !designing && (
                  <>
                    {status === "ready" && model_info?.material_repairs > 0 && (
                      <InventoryCaption>
                        {text("material_repair")}
                      </InventoryCaption>
                    )}
                    {status === "ready" &&
                      (model_info?.animations > 0 ||
                        model_info?.effects > 0) && (
                        <PreviewAnimationToggle
                          checked={options.animation}
                          on_change={(value) => set_option("animation", value)}
                        />
                      )}
                    {status === "ready" &&
                      category === "character" &&
                      model_info?.rig && (
                        <InventoryRigControls
                          key={asset.id}
                          rig={model_info.rig}
                          clips={model_info.clips}
                          options={options}
                          on_change={(changes) =>
                            set_options((current) => ({
                              ...current,
                              ...changes,
                            }))
                          }
                        />
                      )}
                    {status === "ready" && model_info?.effects > 0 && (
                      <>
                        <PreviewFlameColor
                          value={options.flame_cardinality}
                          on_change={(value) =>
                            set_option("flame_cardinality", value)
                          }
                        />
                        <InventoryCaption>
                          {text("flame_help")}
                        </InventoryCaption>
                      </>
                    )}
                    <PreviewScaleControls
                      scale={options.scale}
                      height={model_info?.height ?? null}
                      on_change={(value) => set_option("scale", value)}
                    />
                    {asset.id === "grasses-2" && (
                      <>
                        {range("density", 0, 8, 0.25, "×")}
                        <InventoryCaption>
                          {text("density_help")}
                        </InventoryCaption>
                      </>
                    )}
                    <PreviewLightingControls
                      direction={options.lighting}
                      intensity={options.strength}
                      on_change={(field, value) =>
                        set_option(
                          field === "direction" ? "lighting" : "strength",
                          value,
                        )
                      }
                    />
                    {["normal", "roughness", "wireframe", "reference"].map(
                      (key) => (
                        <label key={key}>
                          <input
                            type="checkbox"
                            checked={options[key]}
                            onChange={(event) =>
                              set_option(key, event.target.checked)
                            }
                          />
                          {text(key)}
                        </label>
                      ),
                    )}
                    <button
                      onClick={() => {
                        set_options({ ...DEFAULT_INVENTORY_PREVIEW });
                        set_reset((value) => value + 1);
                      }}
                    >
                      {text("reset")}
                    </button>
                    <InventoryCaption>
                      {status === "ready" && model_info
                        ? text("ready")
                            .replace("{triangles}", model_info.triangles)
                            .replace("{materials}", model_info.materials)
                            .replace("{textures}", model_info.textures)
                        : text(status)}
                    </InventoryCaption>
                  </>
                )}
              </InventoryControls>
            )}
          </>
        )}
      </InventoryWorkspace>
      <InventoryCaption>
        {text(
          midi
            ? "midi_note"
            : media
              ? "media_note"
              : expression
                ? "expression_note"
                : "note",
        )}
      </InventoryCaption>
    </InventoryLayout>
  );
}
