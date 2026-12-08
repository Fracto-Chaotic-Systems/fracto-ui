import AppText from "../../AppText.jsx";
import { MainStyles as styles } from "../../styles/MainStyles.jsx";
import { KEY_GAMES_EXPRESSIONS_TITLE } from "../../text/GamesText.jsx";
import GamesInventory from "./GamesInventory.jsx";

/**
 * Facial expressions in the shared catalog: recipes of ARKit face-shape weights,
 * previewed on a character from the characters catalog, with variants.
 */
export default function GamesExpressions() {
  return (
    <GamesInventory category="expression">
      <styles.SectionTitle>
        {AppText.get(KEY_GAMES_EXPRESSIONS_TITLE)}
      </styles.SectionTitle>
    </GamesInventory>
  );
}
