import AppText from "../../AppText.jsx";
import { MainStyles as styles } from "../../styles/MainStyles.jsx";
import { KEY_GAMES_MEDIA_TITLE } from "../../text/GamesText.jsx";
import GamesInventory from "./GamesInventory.jsx";

/** Images, video and audio in the shared catalog (folders, provenance, history). */
export default function GamesMedia() {
  return (
    <GamesInventory category="media">
      <styles.SectionTitle>
        {AppText.get(KEY_GAMES_MEDIA_TITLE)}
      </styles.SectionTitle>
    </GamesInventory>
  );
}
