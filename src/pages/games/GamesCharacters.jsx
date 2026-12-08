import AppText from "../../AppText.jsx";
import { MainStyles as styles } from "../../styles/MainStyles.jsx";
import { KEY_GAMES_CHARACTERS_TITLE } from "../../text/GamesText.jsx";
import GamesInventory from "./GamesInventory.jsx";

/** 3D game characters in the shared catalog (folders, provenance, history). */
export default function GamesCharacters() {
  return (
    <GamesInventory category="character">
      <styles.SectionTitle>
        {AppText.get(KEY_GAMES_CHARACTERS_TITLE)}
      </styles.SectionTitle>
    </GamesInventory>
  );
}
