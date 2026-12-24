import { useSearchParams } from "react-router-dom";
import React, { Component } from "react";

import SplitterLayout from "./utils/SplitterLayout.jsx";
import Sidebar, { SIDEBAR_BREAKER } from "./utils/Sidebar.jsx";

import { MainStyles as styles } from "../styles/MainStyles.jsx";
import AppSettings from "../AppSettings.jsx";
import {
  GAMES_OVERVIEW,
  GAMES_WORDNET,
  GAMES_WORLDS,
  GAMES_LAYOUTS,
  GAMES_TEST,
  GAMES_PLAY,
  GAMES_INVENTORY,
  GAMES_CHARACTERS,
  GAMES_POPULATION,
  GAMES_EXPRESSIONS,
  GAMES_COMPOSITES,
  GAMES_ENVIRONMENTS,
  GAMES_MEDIA,
  GAMES_MIDI,
  GAMES_SETTINGS,
  GAMES_STATUS,
  KEY_GAMES_SECTION,
  KEY_GAMES_SPLITTER_POS_PX,
} from "../settings/GamesSettings.jsx";

import AppText from "../AppText.jsx";
import {
  KEY_SIDEBAR_OVERVIEW,
  KEY_SIDEBAR_SETTINGS,
  KEY_SIDEBAR_STATUS,
} from "../text/RootText.jsx";

import GamesWordnet from "./games/GamesWordnet.jsx";
import GamesWorlds from "./games/GamesWorlds.jsx";
import GamesLayouts from "./games/GamesLayouts.jsx";
import GamesTest from "./games/GamesTest.jsx";
import GamesPlay from "./games/GamesPlay.jsx";
import GamesIngredients from "./games/GamesIngredients.jsx";
import GamesCharacters from "./games/GamesCharacters.jsx";
import GamesPopulation from "./games/GamesPopulation.jsx";
import GamesExpressions from "./games/GamesExpressions.jsx";
import GamesComposites from "./games/GamesComposites.jsx";
import GamesEnvironments from "./games/GamesEnvironments.jsx";
import GamesMedia from "./games/GamesMedia.jsx";
import GamesMidi from "./games/GamesMidi.jsx";
import {
  KEY_GAMES_LAYOUTS,
  KEY_GAMES_TEST,
  KEY_GAMES_PLAY,
  KEY_GAMES_INVENTORY,
  KEY_GAMES_CHARACTERS,
  KEY_GAMES_POPULATION,
  KEY_GAMES_EXPRESSIONS,
  KEY_GAMES_MODELS,
  KEY_GAMES_COMPOSITES,
  KEY_GAMES_ENVIRONMENTS,
  KEY_GAMES_MEDIA,
  KEY_GAMES_MIDI,
  KEY_GAMES_WORDNET,
  KEY_GAMES_WORLDS,
} from "../text/GamesText.jsx";

const SIDEBAR_LIST = [
  {
    title_key: KEY_SIDEBAR_OVERVIEW,
    section_code: GAMES_OVERVIEW,
    right_pane: null,
  },
  { section_code: SIDEBAR_BREAKER },
  {
    title_key: KEY_GAMES_WORLDS,
    section_code: GAMES_WORLDS,
    right_pane: <GamesWorlds />,
  },
  {
    title_key: KEY_GAMES_LAYOUTS,
    section_code: GAMES_LAYOUTS,
    right_pane: <GamesLayouts />,
  },
  {
    title_key: KEY_GAMES_TEST,
    section_code: GAMES_TEST,
    right_pane: <GamesTest />,
  },
  {
    title_key: KEY_GAMES_PLAY,
    section_code: GAMES_PLAY,
    right_pane: <GamesPlay />,
  },
  { section_code: SIDEBAR_BREAKER, section_text_key: KEY_GAMES_MODELS },
  {
    title_key: KEY_GAMES_MIDI,
    section_code: GAMES_MIDI,
    right_pane: <GamesMidi />,
  },
  {
    title_key: KEY_GAMES_MEDIA,
    section_code: GAMES_MEDIA,
    right_pane: <GamesMedia />,
  },
  {
    title_key: KEY_GAMES_INVENTORY,
    section_code: GAMES_INVENTORY,
    right_pane: <GamesIngredients />,
  },
  {
    title_key: KEY_GAMES_CHARACTERS,
    section_code: GAMES_CHARACTERS,
    right_pane: <GamesCharacters />,
  },
  {
    title_key: KEY_GAMES_POPULATION,
    section_code: GAMES_POPULATION,
    right_pane: <GamesPopulation />,
  },
  {
    title_key: KEY_GAMES_EXPRESSIONS,
    section_code: GAMES_EXPRESSIONS,
    right_pane: <GamesExpressions />,
  },
  {
    title_key: KEY_GAMES_COMPOSITES,
    section_code: GAMES_COMPOSITES,
    right_pane: <GamesComposites />,
  },
  {
    title_key: KEY_GAMES_ENVIRONMENTS,
    section_code: GAMES_ENVIRONMENTS,
    right_pane: <GamesEnvironments />,
  },
  { section_code: SIDEBAR_BREAKER },
  {
    title_key: KEY_GAMES_WORDNET,
    section_code: GAMES_WORDNET,
    right_pane: <GamesWordnet />,
  },
  {
    title_key: KEY_SIDEBAR_SETTINGS,
    section_code: GAMES_SETTINGS,
    right_pane: null,
  },
  {
    title_key: KEY_SIDEBAR_STATUS,
    section_code: GAMES_STATUS,
    right_pane: null,
  },
];

export class Games extends Component {
  state = { section_code: GAMES_OVERVIEW };

  sidebar_select = (section_code) => {
    this.props.on_sidebar_select?.(section_code);
    AppSettings.on_settings_changed({
      [KEY_GAMES_SECTION]: section_code,
    });
    this.setState({ section_code });
  };

  componentDidMount() {
    const section_code = this.props.synset_id
      ? GAMES_WORDNET
      : this.props.world_card
        ? GAMES_WORLDS
        : AppSettings.get(KEY_GAMES_SECTION);
    // A remembered section that no longer exists opens the overview.
    const known = SIDEBAR_LIST.some(
      (item) => item.section_code === section_code,
    );
    this.setState({ section_code: known ? section_code : GAMES_OVERVIEW });
  }

  componentDidUpdate(previous) {
    if (this.props.synset_id && previous.synset_id !== this.props.synset_id) {
      this.sidebar_select(GAMES_WORDNET);
    } else if (
      this.props.world_card &&
      previous.world_card !== this.props.world_card
    ) {
      this.sidebar_select(GAMES_WORLDS);
    }
  }

  render_left_pane = () => {
    const { section_code } = this.state;
    const sidebar_list = SIDEBAR_LIST.map((entry) => {
      if (entry.title_key) {
        entry.title = AppText.get(entry.title_key);
      }
      return entry;
    });
    const sidebar = (
      <Sidebar
        sidebar_list={sidebar_list}
        section_code={section_code}
        on_change={this.sidebar_select}
      />
    );
    return <styles.PaneWrapper>{sidebar}</styles.PaneWrapper>;
  };

  render_right_pane = () => {
    const { section_code } = this.state;
    const section = SIDEBAR_LIST.find(
      (item) => item.section_code === section_code,
    );
    return (
      <styles.PaneWrapper
        style={
          [
            GAMES_LAYOUTS,
            GAMES_TEST,
            GAMES_PLAY,
            GAMES_INVENTORY,
            GAMES_CHARACTERS,
            GAMES_POPULATION,
            GAMES_EXPRESSIONS,
            GAMES_COMPOSITES,
            GAMES_ENVIRONMENTS,
            GAMES_MEDIA,
            GAMES_MIDI,
          ].includes(section_code)
            ? { height: "100%" }
            : undefined
        }
      >
        {section_code === GAMES_WORDNET ? (
          <GamesWordnet synset_id={this.props.synset_id} />
        ) : section ? (
          section.right_pane
        ) : (
          ""
        )}
      </styles.PaneWrapper>
    );
  };

  render() {
    const left_pane = this.render_left_pane();
    const right_pane = this.render_right_pane();
    return (
      <SplitterLayout
        key={"Games-splitter"}
        left_content={left_pane}
        right_content={right_pane}
        splitter_pos_key={KEY_GAMES_SPLITTER_POS_PX}
      />
    );
  }
}

const GamesRoute = () => {
  const [params, set_params] = useSearchParams();
  const on_sidebar_select = (section) => {
    const next = new URLSearchParams(params);
    if (section !== GAMES_WORDNET) next.delete("synset");
    if (section !== GAMES_WORLDS) next.delete("card");
    if (next.toString() !== params.toString()) set_params(next);
  };
  return (
    <Games
      synset_id={params.get("synset")}
      world_card={params.get("card")}
      on_sidebar_select={on_sidebar_select}
    />
  );
};
export default GamesRoute;
