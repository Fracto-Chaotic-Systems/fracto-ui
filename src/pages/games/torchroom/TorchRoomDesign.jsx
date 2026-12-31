import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import AppSettings from "../../../AppSettings.jsx";
import AppText from "../../../AppText.jsx";
import { KEY_GAMES_TORCH_ROOM_DETAIL } from "../../../settings/GamesSettings.jsx";
import {
  KEY_GAMES_PLAY_DISPLAY,
  POPULATION_TEXT,
  TORCH_ROOM_TEXT,
} from "../../../text/GamesText.jsx";
import { load_inventory_model } from "../InventoryModelLoader.js";
import FullScreenDisplay, { FullScreenSwitch } from "../FullScreenDisplay.jsx";
import { SettingsSection, SliderItem, ToggleItem } from "../SettingsStyles.jsx";
import useFullScreen from "../useFullScreen.js";
import { InventoryCaption } from "../InventoryStyles.jsx";
import { ARRIVAL_MOVEMENT } from "../pedestal/Arrival.js";
import { load_kit } from "../population/KitFile.js";
import {
  create_movement_library,
  kit_url,
  list_movements,
  load_population,
} from "../population/PopulationApi.js";
import { act_label } from "../population/PopulationActs.js";
import { review_of, with_genes } from "../population/PopulationReview.js";
import { create_population_scene } from "../population/PopulationScene.js";
import {
  ROOM_PARTS,
  create_room_stage,
  layout_of,
  room_light,
} from "./RoomStage.js";

const SPECIES = "docent";
const text = (key) => AppText.get(TORCH_ROOM_TEXT[key]);
const USUAL_LIGHT = 35; // percent
const BUDGETS = [500000, 750000, 1000000, 2000000, 3000000]; // or "auto", or "full"
const PARTS = [...ROOM_PARTS, "docents"];
const ALL_SHOWN = Object.fromEntries(PARTS.map((name) => [name, true]));

/**
 * Design mode of a torch room on the areas page: the room with all its docents on their pedestals, looked
 * into from outside, over the wall that is nearest. What of it is seen can be chosen. `controls_host`: where
 * in the right panel its controls go; in full screen they are in the drawer behind the gear.
 */
export default function TorchRoomDesign({
  asset,
  retry,
  on_status,
  controls_host,
}) {
  const frame = useRef(null), // what fills the screen, with
    host = useRef(null), // the picture in it
    scene = useRef(null),
    room = useRef(null),
    count = useRef(""), // of triangles, written twice a second into
    drawn = useRef(null);
  const [data, set_data] = useState(null), // of all rooms
    [there, set_there] = useState(null), // the scene that is shown, by its asset
    [doing, set_doing] = useState("loading"),
    [shown, set_shown] = useState(ALL_SHOWN),
    [light, set_light] = useState(USUAL_LIGHT),
    [budget, set_budget] = useState(
      () => AppSettings.get(KEY_GAMES_TORCH_ROOM_DETAIL) ?? "auto",
    ),
    [movement, set_movement] = useState("idle"),
    [playing, set_playing] = useState(true),
    [picked, set_picked] = useState(null);
  const screen = useFullScreen(frame),
    { full } = screen;
  // The controls move between the panel and the picture; the count goes along.
  const count_here = useCallback((node) => {
    drawn.current = node;
    if (node) node.textContent = count.current;
  }, []);
  const library = useMemo(() => create_movement_library(SPECIES), []);

  useEffect(() => {
    let current = true;
    Promise.all([
      load_kit(kit_url(SPECIES)),
      load_population(SPECIES),
      list_movements(SPECIES),
      library(ARRIVAL_MOVEMENT).catch(() => null),
      library("idle").catch(() => null),
    ]).then(
      ([kit, population, movements, landing, resting]) =>
        current && set_data({ kit, population, movements, landing, resting }),
      () => current && on_status("error"),
    );
    return () => {
      current = false;
    };
  }, [library, retry, on_status]);

  useEffect(() => {
    if (!data) return undefined;
    let current = true;
    const { kit, population, landing, resting } = data,
      { world } = layout_of(asset.id);
    load_inventory_model(asset)
      .then((model) => {
        if (!current) return;
        room.current = create_room_stage({ asset, model });
        scene.current = create_population_scene(host.current, {
          kit,
          file_url: kit_url(SPECIES),
          label: asset.name,
          landing,
          resting,
          room: room.current,
          on_status: set_doing,
          on_pick: set_picked,
          on_detail: ({ triangles, overall }) => {
            count.current = text("triangles")
              .replace("{count}", triangles.toLocaleString())
              .replace("{overall}", overall.toLocaleString());
            if (drawn.current) drawn.current.textContent = count.current;
          },
        });
        scene.current.show(
          population.individuals
            .filter((person) => person.world === world)
            .map((person) =>
              with_genes(person, review_of(population, person.id)),
            ),
          { family: true },
        );
        scene.current.look("whole");
        set_there(asset);
        on_status("ready");
      })
      .catch((error) => {
        console.error(error);
        if (current) on_status("model_error");
      });
    return () => {
      current = false;
      scene.current?.dispose();
      scene.current = null;
      set_there(null);
      set_picked(null);
    };
  }, [data, asset, retry, on_status]);

  useEffect(() => {
    if (!there) return;
    const { docents, ...parts } = shown;
    scene.current?.set_parts(parts);
    scene.current?.set_crowd(docents);
  }, [there, shown]);
  useEffect(() => {
    if (!there) return;
    room.current.set_light(light / 100);
    scene.current?.set_effects(room_light(light / 100));
  }, [there, light]);
  useEffect(() => {
    if (there) scene.current?.set_budget(Number(budget) || budget);
  }, [there, budget]);
  useEffect(() => {
    if (there) scene.current?.set_playing(playing);
  }, [there, playing]);
  useEffect(() => {
    if (!there) return undefined;
    let current = true;
    library(movement, "idle").then(
      (item) => current && scene.current?.play(item),
      () => current && set_doing("movement_failed"),
    );
    return () => {
      current = false;
    };
  }, [there, movement, library]);

  const acts = data?.movements,
    groups = acts?.groups.length
      ? acts.groups
      : [{ title: "", names: acts?.names ?? [] }];
  // Sections as in the settings of the game; there they begin closed, in the page's panel open.
  const controls = (
    <>
      <SettingsSection open={!full}>
        <summary>{AppText.get(KEY_GAMES_PLAY_DISPLAY)}</summary>
        <FullScreenSwitch screen={screen} />
        <SliderItem>
          {text("light")}
          <output>{light}%</output>
          <input
            type="range"
            aria-label={text("light")}
            aria-valuetext={`${light}%`}
            min={0}
            max={100}
            step={5}
            value={light}
            onChange={(event) => set_light(Number(event.target.value))}
          />
        </SliderItem>
        <ToggleItem title={text("budget_help")}>
          {text("budget")}
          <select
            value={budget}
            onChange={(event) => {
              set_budget(event.target.value);
              AppSettings.on_settings_changed({
                [KEY_GAMES_TORCH_ROOM_DETAIL]: event.target.value,
              });
            }}
          >
            <option value="auto">
              {AppText.get(POPULATION_TEXT.detail_auto)}
            </option>
            {BUDGETS.map((most) => (
              <option key={most} value={String(most)}>
                {most.toLocaleString()}
              </option>
            ))}
            <option value="full">
              {AppText.get(POPULATION_TEXT.detail_full)}
            </option>
          </select>
        </ToggleItem>
        <ToggleItem as="div">
          <button type="button" onClick={() => scene.current?.look("whole")}>
            {text("face_door")}
          </button>
        </ToggleItem>
      </SettingsSection>
      <SettingsSection open={!full}>
        <summary>{text("shown")}</summary>
        {PARTS.map((name) => (
          <ToggleItem key={name}>
            {text(`part_${name}`)}
            <input
              type="checkbox"
              checked={shown[name]}
              onChange={(event) =>
                set_shown((now) => ({ ...now, [name]: event.target.checked }))
              }
            />
          </ToggleItem>
        ))}
      </SettingsSection>
      <SettingsSection open={!full}>
        <summary>{text("part_docents")}</summary>
        <ToggleItem>
          {text("movement")}
          <select
            value={movement}
            onChange={(event) => set_movement(event.target.value)}
          >
            {groups.map(({ title, names }) => (
              <optgroup key={title} label={title || text("movement")}>
                {names.map((name) => (
                  <option key={name} value={name}>
                    {act_label(name)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </ToggleItem>
        <ToggleItem>
          {text("play")}
          <input
            type="checkbox"
            checked={playing}
            onChange={(event) => set_playing(event.target.checked)}
          />
        </ToggleItem>
        <ToggleItem as="div">
          <button
            type="button"
            disabled={doing !== "ready"}
            onClick={() => scene.current?.arrive()}
          >
            {text("arrive")}
          </button>
        </ToggleItem>
      </SettingsSection>
      <InventoryCaption role="status">
        {doing === "ready"
          ? picked
            ? text("picked").replace("{code}", picked)
            : text("help")
          : AppText.get(POPULATION_TEXT[doing])}
      </InventoryCaption>
      <InventoryCaption ref={count_here} />
    </>
  );
  return (
    <>
      <FullScreenDisplay
        frame={frame}
        screen={screen}
        picture={host}
        picture_key={`${asset.id}:${retry}`}
        style={{ background: "#000000", flexBasis: "78%" }}
      >
        {controls}
      </FullScreenDisplay>
      {!full && controls_host && createPortal(controls, controls_host)}
    </>
  );
}
