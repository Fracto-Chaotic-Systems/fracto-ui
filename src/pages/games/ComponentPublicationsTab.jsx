import AppText from "../../AppText.jsx";
import { COMPONENT_STAGE_TEXT } from "../../text/GamesText.jsx";
import { StageHistoryList } from "./ComponentStageStyles.jsx";

const text = (key) => AppText.get(COMPONENT_STAGE_TEXT[key]);

/**
 * The "published" tab: the component's publish decisions, newest first, like
 * a commit log. The first entry is what the game plays.
 */
export default function ComponentPublicationsTab({ revision, publications }) {
  if (!revision) return <p>{text("history_unsaved")}</p>;
  if (publications.loading)
    return <p role="status">{text("published_loading")}</p>;
  if (publications.failed)
    return (
      <p role="alert">
        {text("publish_error")}{" "}
        <button onClick={publications.retry}>{text("retry")}</button>
      </p>
    );
  if (!publications.log) return <p>{text("published_empty")}</p>;
  return (
    <StageHistoryList>
      {publications.log.entries.map((entry, index) => (
        <li key={entry.release}>
          <time dateTime={entry.published_at}>
            {entry.published_at.slice(0, 10)}
          </time>{" "}
          ·{" "}
          {text("published_revision").replace(
            "{revision}",
            entry.source_revision,
          )}{" "}
          · <code title={entry.release}>{entry.release.slice(0, 8)}</code>
          {index === 0 && <> · {text("published_in_game")}</>}
          <p>{entry.message}</p>
          {entry.variants.length > 0 && (
            <p>
              {text("published_variants")}{" "}
              {entry.variants.map((variant) => variant.name).join(", ")}
            </p>
          )}
        </li>
      ))}
    </StageHistoryList>
  );
}
