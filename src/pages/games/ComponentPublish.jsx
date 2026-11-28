import { useState } from "react";
import AppText from "../../AppText.jsx";
import { COMPONENT_STAGE_TEXT } from "../../text/GamesText.jsx";
import { publish_component_for_play } from "./ComponentPublicationApi.js";
import { StagePublishForm } from "./ComponentStageStyles.jsx";

const text = (key) => AppText.get(COMPONENT_STAGE_TEXT[key]);
const MESSAGE_LIMIT = 200;

/**
 * "publish to game": after the click, the user writes and confirms a
 * commit-like phrase describing the decision. Publishing is a lab step; it
 * packages the saved revision, carries its variants forward and becomes the
 * game's release. Shown once the component is saved; enabled when the saved
 * revision is newer than the game's.
 */
export default function ComponentPublish({ editor, publications, on_published }) {
  const [open, set_open] = useState(false);
  const [message, set_message] = useState("");
  const [status, set_status] = useState(null);
  const [working, set_working] = useState(false);
  if (!editor.revision) return null;
  const current = publications.log?.entries[0] ?? null;
  const up_to_date = current && current.source_revision >= editor.revision;
  const can_publish =
    !editor.dirty &&
    !editor.busy &&
    !working &&
    !publications.loading &&
    !publications.failed &&
    !up_to_date;
  const trimmed = message.trim();
  const confirm = async (event) => {
    event.preventDefault();
    if (!trimmed || working) return;
    set_working(true);
    set_status(null);
    try {
      const result = await publish_component_for_play(editor.history.present.id, trimmed);
      set_open(false);
      set_message("");
      set_status({
        ok: true,
        text: text("publish_done").replace(
          "{revision}",
          result.entry.source_revision,
        ),
      });
      on_published?.(result);
    } catch (error) {
      set_status({
        ok: false,
        text:
          error.message === "variant_no_longer_applies"
            ? text("publish_variant").replace("{name}", error.detail ?? "")
            : text(
                [
                  "already_published",
                  "invalid_publication_message",
                  "publication_key_taken",
                  "publication_component_changed",
                ].includes(error.message)
                  ? `publish_${error.message}`
                  : "publish_error",
              ),
      });
    } finally {
      set_working(false);
    }
  };
  return (
    <>
      {" "}
      <button
        disabled={!can_publish || open}
        title={text(
          editor.dirty
            ? "publish_save_first"
            : up_to_date
              ? "publish_up_to_date"
              : "publish_help",
        )}
        onClick={() => {
          set_status(null);
          set_open(true);
        }}
      >
        {text("publish")}
      </button>
      {up_to_date && !open && (
        <span role="status">
          {" "}
          {text("publish_current").replace("{revision}", current.source_revision)}
        </span>
      )}
      {open && (
        <StagePublishForm onSubmit={confirm}>
          <label>
            {text("publish_message")}
            <input
              autoFocus
              value={message}
              maxLength={MESSAGE_LIMIT}
              placeholder={text("publish_placeholder")}
              disabled={working}
              onChange={(event) => set_message(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && !working) set_open(false);
              }}
            />
          </label>
          <button type="submit" disabled={!trimmed || working}>
            {text(working ? "publish_working" : "publish_confirm")}
          </button>{" "}
          <button
            type="button"
            disabled={working}
            onClick={() => set_open(false)}
          >
            {text("cancel")}
          </button>
        </StagePublishForm>
      )}
      {status && (
        <p role={status.ok ? "status" : "alert"}>{status.text}</p>
      )}
    </>
  );
}
