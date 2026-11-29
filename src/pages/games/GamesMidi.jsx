import AppText from "../../AppText.jsx";
import { MainStyles as styles } from "../../styles/MainStyles.jsx";
import { KEY_GAMES_MIDI_TITLE } from "../../text/GamesText.jsx";
import GamesInventory from "./GamesInventory.jsx";

/** MIDI files in the shared catalog, played by the All Music player. */
export default function GamesMidi() {
  return (
    <GamesInventory category="midi">
      <styles.SectionTitle>
        {AppText.get(KEY_GAMES_MIDI_TITLE)}
      </styles.SectionTitle>
    </GamesInventory>
  );
}
