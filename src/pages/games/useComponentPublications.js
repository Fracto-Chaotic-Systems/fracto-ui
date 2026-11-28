import { useEffect, useState } from "react";
import { load_component_publications } from "./ComponentPublicationApi.js";

/**
 * A saved component's publication log. Reloads when the component, its saved
 * revision or `version` (bumped after a publish) changes.
 */
export default function useComponentPublications(id, revision, version = 0) {
  const [state, set_state] = useState({ key: null, log: null, failed: false });
  const [attempt, set_attempt] = useState(0);
  const key = `${id}:${revision}:${version}:${attempt}`;
  useEffect(() => {
    if (!revision) return;
    const controller = new AbortController();
    load_component_publications(id, controller.signal)
      .then((log) => set_state({ key, log, failed: false }))
      .catch(() => {
        if (!controller.signal.aborted)
          set_state({ key, log: null, failed: true });
      });
    return () => controller.abort();
  }, [id, revision, key]);
  return {
    loading: Boolean(revision) && state.key !== key,
    log: state.key === key ? state.log : null,
    failed: state.key === key && state.failed,
    retry: () => set_attempt((value) => value + 1),
  };
}
