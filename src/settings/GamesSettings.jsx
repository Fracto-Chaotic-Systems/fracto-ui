import {
  TYPE_BOOLEAN,
  TYPE_NUMBER,
  TYPE_STRING,
  TYPE_OBJECT,
} from "../AppSettings.jsx";
import { DEFAULT_SIDEBAR_WIDTH } from "../constants.jsx";
import { DEFAULT_INSTRUMENT_SETTINGS } from "../pages/games/flight/FlightInstrumentSettings.js";
import { DEFAULT_FLIGHT_CONTROL_SETTINGS } from "../pages/games/controllers/FlightControlSettings.js";
import { DEFAULT_FLIGHT_HAZE_PERCENT } from "../pages/games/flight/FlightAtmosphere.js";
import { INVENTORY_TREE_STATE_DEFAULT } from "../pages/games/InventoryTreeState.js";

const GAMES_FOLDER = "games";
export const KEY_GAMES_FLIGHT_MESH_SERVER = `${GAMES_FOLDER}/flight_mesh_server`;
export const KEY_GAMES_CONSTRUCTION_MEMORY = `${GAMES_FOLDER}/construction_memory_v1`;
export const KEY_GAMES_PLAY_DASHBOARD_BACKGROUND = `${GAMES_FOLDER}/play_dashboard_background`;
export const KEY_GAMES_PLAY_NIGHT_FLIGHT = `${GAMES_FOLDER}/play_night_flight`;

export const KEY_GAMES_SPLITTER_POS_PX = `${GAMES_FOLDER}/splitter_pos_px`;
export const KEY_GAMES_WORDNET_SPLITTER_POS_PX = `${GAMES_FOLDER}/wordnet_splitter_pos_px`;
export const KEY_GAMES_SECTION = `${GAMES_FOLDER}/games_section`;
export const KEY_GAMES_LAYOUTS_SELECTION = `${GAMES_FOLDER}/layouts_selection`;
export const KEY_GAMES_POPULATION_SELECTION = `${GAMES_FOLDER}/population_selection`;
export const KEY_GAMES_POPULATION_DETAIL = `${GAMES_FOLDER}/population_detail`;
export const KEY_GAMES_HAND_DRAFTS = `${GAMES_FOLDER}/hand_drafts`;
export const KEY_GAMES_SIGN_DRAFTS = `${GAMES_FOLDER}/sign_drafts`;
export const KEY_GAMES_EXPRESSIONS_TAB = `${GAMES_FOLDER}/expressions_tab`;
export const KEY_GAMES_HAND_WORKPLACE = `${GAMES_FOLDER}/hand_workplace`;
export const KEY_GAMES_SIGN_WORKPLACE = `${GAMES_FOLDER}/sign_workplace`;
export const KEY_GAMES_TORCH_ROOM_DETAIL = `${GAMES_FOLDER}/torch_room_detail`;
export const KEY_GAMES_POPULATION_EFFECTS = `${GAMES_FOLDER}/population_effects`;
export const KEY_GAMES_POPULATION_TREE_STATE = `${GAMES_FOLDER}/population_tree_state`;
export const KEY_GAMES_LAYOUTS_TREE_STATE = `${GAMES_FOLDER}/layouts_tree_state`;
export const KEY_GAMES_CATALOG_TREE_STATE = `${GAMES_FOLDER}/catalog_tree_state`;
export const KEY_GAMES_PLAY_SETTINGS_POSITION = `${GAMES_FOLDER}/play_settings_position`;
export const KEY_GAMES_PLAY_FULL_SCREEN = `${GAMES_FOLDER}/play_full_screen`;
export const KEY_GAMES_PLAY_CANVAS_SHAPE = `${GAMES_FOLDER}/play_canvas_shape`;
export const KEY_GAMES_PLAY_FISHEYE = `${GAMES_FOLDER}/play_fisheye`;
export const KEY_GAMES_PLAY_HAZE = `${GAMES_FOLDER}/play_haze_percent`;
export const KEY_GAMES_PLAY_FISHEYE_STRENGTH = `${GAMES_FOLDER}/play_fisheye_strength`;
export const KEY_GAMES_PLAY_CONTROLLER = `${GAMES_FOLDER}/play_controller`;
export const KEY_GAMES_PLAY_CONTROLLER_COLOR = `${GAMES_FOLDER}/play_controller_color`;
export const KEY_GAMES_PLAY_INSTRUMENTS = `${GAMES_FOLDER}/play_instruments`;
export const KEY_GAMES_PLAY_FLIGHT_CONTROLS = `${GAMES_FOLDER}/play_flight_controls`;

export const KEY_GAMES_WORLDS_DRAFT_VERSION = `${GAMES_FOLDER}/worlds_draft_version`;
export const KEY_GAMES_WORLD_MAPPING = `${GAMES_FOLDER}/world_mapping`;

export const GAMES_OVERVIEW = "games_overview";
export const GAMES_WORLDS = "games_worlds";
export const GAMES_LAYOUTS = "games_layouts";
export const GAMES_TEST = "games_test";
export const GAMES_PLAY = "games_play";
export const GAMES_INVENTORY = "games_inventory";
export const GAMES_CHARACTERS = "games_characters";
export const GAMES_POPULATION = "games_population";
export const GAMES_EXPRESSIONS = "games_expressions";
export const GAMES_COMPOSITES = "games_composites";
export const GAMES_ENVIRONMENTS = "games_environments";
export const GAMES_MEDIA = "games_media";
export const GAMES_MIDI = "games_midi";
export const GAMES_WORDNET = "games_wordnet";
export const GAMES_SETTINGS = "games_settings";
export const GAMES_STATUS = "games_status";

export const APP_GAMES_SETTINGS = {
  [KEY_GAMES_LAYOUTS_SELECTION]: {
    data_type: TYPE_STRING,
    default_value: "torch:1",
    description:
      "selected entry of the plan layouts tree (torch:<t>, ring:<t>/<n> or emblem:<t>/<n>/<label>); torch 1 on a first visit",
    persist: true,
  },
  [KEY_GAMES_POPULATION_SELECTION]: {
    data_type: TYPE_STRING,
    default_value: "world:3",
    description:
      "selected entry of the docents tree (torch:<t>, world:<n> or a room code, W5-N2b); a small team on a first visit",
    persist: true,
  },
  [KEY_GAMES_HAND_DRAFTS]: {
    data_type: TYPE_OBJECT,
    default_value: {},
    description:
      "hand shapes made on the expressions page that are not saved to the project yet, by letter: { fingers, wrist } in degrees",
    persist: true,
    max_persist_length: 40000, // all 26 letters need about 10000; the usual 1000 would drop them without a word
  },
  [KEY_GAMES_SIGN_DRAFTS]: {
    data_type: TYPE_OBJECT,
    default_value: {},
    description:
      "entries of the docents' vocabulary of signs, made on the expressions page, that are not saved to the project yet, by id",
    persist: true,
    max_persist_length: 200000, // one entry can have several thousand characters
  },
  [KEY_GAMES_EXPRESSIONS_TAB]: {
    data_type: TYPE_STRING,
    default_value: "face",
    description: "the open tab of the expressions page: face, hands or signs",
    persist: true,
  },
  [KEY_GAMES_HAND_WORKPLACE]: {
    data_type: TYPE_OBJECT,
    default_value: {},
    description:
      "the hand last worked on at the expressions page, and how it was shown: docent, side, view, open sections, what was copied",
    persist: true,
    max_persist_length: 20000, // with a whole hand that was copied
  },
  [KEY_GAMES_SIGN_WORKPLACE]: {
    data_type: TYPE_OBJECT,
    default_value: {},
    description:
      "the sign last worked on at the expressions page, its moment, and how it was shown: docent, view, joint, filters, open sections, what was copied",
    persist: true,
    max_persist_length: 20000,
  },
  [KEY_GAMES_TORCH_ROOM_DETAIL]: {
    data_type: TYPE_STRING,
    default_value: "auto",
    description:
      "how many triangles design mode of a torch room may draw: auto (as the device keeps up), a number, or full",
    persist: true,
  },
  [KEY_GAMES_POPULATION_DETAIL]: {
    data_type: TYPE_STRING,
    default_value: "auto",
    description:
      "how many triangles the docents page may draw: auto (as the device keeps up), a number, or full",
    persist: true,
  },
  [KEY_GAMES_POPULATION_EFFECTS]: {
    data_type: TYPE_OBJECT,
    default_value: {},
    description:
      "effects on the docents page (light) that are not as usual, by name",
    persist: true,
  },
  [KEY_GAMES_POPULATION_TREE_STATE]: {
    data_type: TYPE_OBJECT,
    default_value: { expanded: [] },
    description: "open branches of the docents tree",
    persist: true,
    max_persist_length: 65536,
  },
  [KEY_GAMES_LAYOUTS_TREE_STATE]: {
    data_type: TYPE_OBJECT,
    default_value: { expanded: [] },
    description: "open branches of the plan layouts tree",
    persist: true,
    max_persist_length: 65536,
  },
  [KEY_GAMES_CATALOG_TREE_STATE]: {
    data_type: TYPE_OBJECT,
    default_value: INVENTORY_TREE_STATE_DEFAULT,
    description:
      "closed folders of each catalog tree (MIDI, media, materials, components, areas)",
    persist: true,
    max_persist_length: 65536,
  },
  [KEY_GAMES_CONSTRUCTION_MEMORY]: {
    data_type: TYPE_OBJECT,
    default_value: { schema_version: 1, patterns: [] },
    description:
      "Explicit browser-local construction preferences and reusable recipe instructions",
    persist: true,
    max_persist_length: 65536,
  },
  [KEY_GAMES_PLAY_HAZE]: {
    data_type: TYPE_NUMBER,
    default_value: DEFAULT_FLIGHT_HAZE_PERCENT,
    description:
      "flight atmosphere haze, 0 percent clear to 100 percent dense fog",
    persist: true,
  },
  [KEY_GAMES_PLAY_CANVAS_SHAPE]: {
    data_type: TYPE_STRING,
    default_value: "cinema",
    description: "flight canvas shape: cinema or 640px circular porthole",
    persist: true,
  },
  [KEY_GAMES_PLAY_FISHEYE_STRENGTH]: {
    data_type: TYPE_NUMBER,
    default_value: -1,
    description:
      "flight fisheye strength, 0–64; -1 inherits the legacy toggle preference",
    persist: true,
  },
  [KEY_GAMES_PLAY_FISHEYE]: {
    data_type: TYPE_BOOLEAN,
    default_value: true,
    description: "mild fisheye lens for the flight canvas",
    persist: true,
  },
  [KEY_GAMES_PLAY_NIGHT_FLIGHT]: {
    data_type: TYPE_BOOLEAN,
    default_value: false,
    description:
      "night-flight dashboard dimming and warm instrument backlighting",
    persist: true,
  },
  [KEY_GAMES_PLAY_DASHBOARD_BACKGROUND]: {
    data_type: TYPE_STRING,
    default_value: "woodgrain",
    description:
      "dashboard background finish: woodgrain, metal, wicker, or pearl",
    persist: true,
  },
  [KEY_GAMES_PLAY_FLIGHT_CONTROLS]: {
    data_type: TYPE_OBJECT,
    default_value: DEFAULT_FLIGHT_CONTROL_SETTINGS,
    description:
      "flight control button/axis mappings, inversion, sensitivity, and dead zone",
    persist: true,
  },
  [KEY_GAMES_PLAY_INSTRUMENTS]: {
    data_type: TYPE_OBJECT,
    default_value: DEFAULT_INSTRUMENT_SETTINGS,
    description:
      "flight instrument visibility, placement, size, units, ranges, and animation",
    persist: true,
  },
  [KEY_GAMES_PLAY_CONTROLLER_COLOR]: {
    data_type: TYPE_STRING,
    default_value: "blue",
    description: "on-screen controller handle color scheme",
    persist: true,
  },
  [KEY_GAMES_PLAY_CONTROLLER]: {
    data_type: TYPE_STRING,
    default_value: "on_screen",
    description: "selected game controller: on_screen, keyboard, or hand_held",
    persist: true,
  },
  [KEY_GAMES_FLIGHT_MESH_SERVER]: {
    data_type: TYPE_STRING,
    default_value: "local",
    description:
      "Flight plans mesh server on the development UI (local, 98 or 182)",
    persist: true,
  },
  [KEY_GAMES_PLAY_FULL_SCREEN]: {
    data_type: TYPE_BOOLEAN,
    default_value: false,
    description:
      "last confirmed fullscreen state of the game play content area",
    persist: true,
  },
  [KEY_GAMES_PLAY_SETTINGS_POSITION]: {
    data_type: TYPE_NUMBER,
    default_value: 0.7,
    description:
      "settings drawer left-edge fraction of the picture's width, on the play page and in every full-screen 3D display (0.5–0.95); default 0.7 gives a 30% drawer width",
    persist: true,
  },
  [KEY_GAMES_WORDNET_SPLITTER_POS_PX]: {
    data_type: TYPE_NUMBER,
    default_value: 450,
    description: "pixel width of the WordNet reference tree pane",
    persist: true,
  },
  [KEY_GAMES_WORLDS_DRAFT_VERSION]: {
    data_type: TYPE_STRING,
    default_value: "",
    description: "editorial worlds proposal already applied to the local draft",
    persist: true,
  },
  [KEY_GAMES_WORLD_MAPPING]: {
    data_type: TYPE_OBJECT,
    default_value: {},
    description: "curated orbital cardinality to WordNet synset mapping",
    persist: true,
    max_persist_length: 100000,
  },
  [KEY_GAMES_SPLITTER_POS_PX]: {
    data_type: TYPE_NUMBER,
    default_value: DEFAULT_SIDEBAR_WIDTH,
    description: "pixel width of the games page leftmost splitter",
    persist: true,
  },
  [KEY_GAMES_SECTION]: {
    data_type: TYPE_STRING,
    default_value: GAMES_OVERVIEW,
    description: "selected section of the games page",
    persist: true,
  },
};
