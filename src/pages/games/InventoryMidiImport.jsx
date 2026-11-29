import { useRef, useState } from "react";
import AppText from "../../AppText.jsx";
import { INVENTORY_TEXT } from "../../text/GamesText.jsx";
import { is_inventory_root } from "./InventoryRoot.js";
import { import_midi_file } from "./InventoryMidiImportApi.js";

const text = (key) => AppText.get(INVENTORY_TEXT[key]);
/**
 * "import midi": choose one or more MIDI files; each is imported in turn into
 * the selected folder (or the root), kept unchanged and measured, then the
 * last one opens in the player.
 */
export default function InventoryMidiImport({
  selected_folder,
  on_imported,
  request,
}) {
  const input = useRef(null);
  const [busy, set_busy] = useState(false);
  const [messages, set_messages] = useState([]);
  const folder_path =
    selected_folder && !is_inventory_root(selected_folder)
      ? selected_folder
      : "";
  const run = async (files) => {
    set_busy(true);
    const lines = [];
    let last = null;
    for (const [index, file] of files.entries()) {
      set_messages([
        ...lines,
        {
          status: true,
          text: text("midi_importing")
            .replace("{index}", index + 1)
            .replace("{total}", files.length)
            .replace("{name}", file.name),
        },
      ]);
      try {
        const result = await import_midi_file(file, folder_path, request);
        last = result.id;
        lines.push({
          status: true,
          text: text(result.duplicate ? "midi_duplicate" : "midi_imported")
            .replace("{name}", file.name)
            .replace("{id}", result.id),
        });
      } catch (error) {
        lines.push({
          status: false,
          text: `${file.name}: ${text(error.message)}`,
        });
      }
    }
    set_messages(lines);
    set_busy(false);
    if (last) await on_imported?.(last);
  };
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept=".mid,.midi,audio/midi,audio/x-midi"
        aria-label={text("midi_import_input")}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length) void run(files);
        }}
      />
      <button disabled={busy} onClick={() => input.current?.click()}>
        {text("midi_import")}
      </button>
      {messages.map((message, index) => (
        <p key={index} role={message.status ? "status" : "alert"}>
          {message.text}
        </p>
      ))}
    </>
  );
}
