import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Color } from "three";
import styled from "styled-components";
import Switch from "@mui/material/Switch";
import AppSettings from "../../../AppSettings.jsx";
import AppText from "../../../AppText.jsx";
import {
  KEY_GAMES_PLAY_FLIGHT_CONTROLS,
  KEY_GAMES_TORCH_ROOM_DETAIL,
} from "../../../settings/GamesSettings.jsx";
import {
  KEY_GAMES_PLAY_DISPLAY,
  POPULATION_TEXT,
  TORCH_ROOM_TEXT,
} from "../../../text/GamesText.jsx";
import { load_inventory_model } from "../InventoryModelLoader.js";
import FullScreenDisplay, { FullScreenSwitch } from "../FullScreenDisplay.jsx";
import { SettingsSection, SliderItem, ToggleItem } from "../SettingsStyles.jsx";
import GameController from "../controllers/GameController.jsx";
import { create_controller_input } from "../controllers/ControllerInput.js";
import useFullScreen from "../useFullScreen.js";
import { InventoryCaption } from "../InventoryStyles.jsx";
import { ARRIVAL_MOVEMENT } from "../pedestal/Arrival.js";
import { PEDESTAL_HEIGHT } from "../pedestal/Pedestal.js";
import { load_kit } from "../population/KitFile.js";
import {
  create_movement_library,
  kit_url,
  list_movements,
  load_population,
  load_vocabulary,
} from "../population/PopulationApi.js";
import {
  SIGN,
  act_groups,
  act_label,
  flat_groups,
  sign_groups,
  without_signs,
} from "../population/PopulationActs.js";
import { create_sign_library } from "../pose/SignMovement.js";
import {
  pattern_hue,
  review_of,
  with_genes,
} from "../population/PopulationReview.js";
import { create_population_scene } from "../population/PopulationScene.js";
import { hsv } from "../population/KitGenes.js";
import { create_room_arrows } from "./RoomArrows.js";
import {
  create_guided_walk,
  create_room_guide,
  place_before,
} from "./RoomGuide.js";
import { room_paths } from "./RoomPaths.js";
import { WALK, create_room_walk, eyes_of } from "./RoomWalk.js";
import { bind_walk_input } from "./RoomWalkInput.js";
import {
  FALL,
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
const Pad = styled.div`
  position: absolute;
  left: 50%;
  bottom: 1rem;
  width: clamp(190px, 26%, 300px);
  aspect-ratio: 276 / 232;
  transform: translateX(-50%);
`;
const ALL_SHOWN = Object.fromEntries(PARTS.map((name) => [name, true]));

/**
 * Design mode of a torch room on the areas page: the room with all its docents on their pedestals, looked
 * into from outside, over the wall that is nearest, or walked through with the eyes of a docent, by clicking or touching
 * arrows, and if wanted with the game's on-screen controller. What of it is seen can be chosen. `controls_host`: where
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
    [picked, set_picked] = useState(null),
    [walking, set_walking] = useState(false),
    [pad_shown, set_pad_shown] = useState(false),
    [walk_shows, set_walk_shows] = useState(null); // for the panel of the controller
  const [pad] = useState(create_controller_input),
    walk = useRef(null);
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
      load_vocabulary(SPECIES),
    ]).then(
      ([kit, population, movements, landing, resting, vocabulary]) => {
        if (!current) return;
        const signs = vocabulary?.signs ?? {};
        set_data({
          kit,
          population,
          movements: without_signs(movements, signs),
          signs: sign_groups(signs, AppText.get(POPULATION_TEXT.signs)),
          sign: create_sign_library({
            kit,
            person: population.individuals[0],
            library,
            vocabulary,
          }),
          landing,
          resting,
        });
      },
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
    (movement.startsWith(SIGN)
      ? data.sign(movement.slice(SIGN.length))
      : library(movement, "idle")
    ).then(
      (item) => current && scene.current?.play(item),
      () => current && set_doing("movement_failed"),
    );
    return () => {
      current = false;
    };
  }, [there, movement, library, data]);

  useEffect(() => {
    if (!there || !walking) return undefined;
    const layout = layout_of(there.id),
      calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
      { kit, population } = data,
      stage = room.current,
      colour = new Color(...hsv(pattern_hue(kit, layout.world), 0.9, 1));
    const input = bind_walk_input({
      canvas: scene.current.canvas,
      pad,
      get_settings: () => AppSettings.get(KEY_GAMES_PLAY_FLIGHT_CONTROLS),
    });
    const heights = new Map(
        population.individuals
          .filter((person) => person.world === layout.world)
          .map((person) => [
            person.id,
            with_genes(person, review_of(population, person.id)).genes[
              kit.height.gene
            ],
          ]),
      ),
      eyes = eyes_of([...heights.values()]);
    const steps = create_room_walk(layout, {
      eyes,
      pedestals: stage.places,
      arrival: calm ? null : stage.arrival,
      height: FALL,
    });
    walk.current = create_guided_walk(
      steps,
      create_room_guide(room_paths(layout, stage.places)),
    );
    const { now, step, arrows, go, visit, met, going } = walk.current,
      signs = create_room_arrows({ get_arrows: arrows, choose: go });
    scene.current.walk({
      colour,
      view: WALK.view,
      now,
      signs,
      met,
      going,
      visit: (code) =>
        visit(
          place_before(
            stage.place_of(code),
            PEDESTAL_HEIGHT + eyes_of([heights.get(code)]) - eyes,
          ),
        ),
      step(seconds) {
        step(input.read(), seconds);
        stage.light_disk(now().light, colour);
      },
    });
    set_walk_shows(input.shown);
    return () => {
      input.dispose();
      stage.light_disk(0, colour);
      scene.current?.walk(null);
      signs.dispose();
      walk.current = null;
      set_walk_shows(null);
    };
  }, [there, walking, data, pad]);

  const acts = data?.movements,
    groups = [
      ...(data?.signs ? flat_groups(data.signs) : []),
      ...act_groups(acts ?? { names: [] }),
    ];
  // Sections as in the settings of the game; there they begin closed, in the page's panel open.
  const controls = (
    <>
      <SettingsSection open={!full}>
        <summary>{AppText.get(KEY_GAMES_PLAY_DISPLAY)}</summary>
        <FullScreenSwitch screen={screen} />
        <ToggleItem>
          {text("walk")}
          <Switch
            checked={walking}
            onChange={(event) => set_walking(event.target.checked)}
          />
        </ToggleItem>
        {walking && (
          <ToggleItem>
            {text("walk_pad")}
            <Switch
              checked={pad_shown}
              onChange={(event) => set_pad_shown(event.target.checked)}
            />
          </ToggleItem>
        )}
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
          {walking ? (
            <button type="button" onClick={() => walk.current?.again()}>
              {text("walk_again")}
            </button>
          ) : (
            <button type="button" onClick={() => scene.current?.look("whole")}>
              {text("face_door")}
            </button>
          )}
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
              <optgroup key={title ?? ""} label={title || text("movement")}>
                {names.map((name) => (
                  <option key={name} value={name}>
                    {data?.signs?.labels[name] ?? act_label(name)}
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
            : text(walking ? "walk_help" : "help")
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
        over={
          walk_shows &&
          pad_shown && (
            <Pad>
              <GameController input={pad} flight_controls={walk_shows} />
            </Pad>
          )
        }
        style={{ background: "#000000", flexBasis: "78%" }}
      >
        {controls}
      </FullScreenDisplay>
      {!full && controls_host && createPortal(controls, controls_host)}
    </>
  );
}
