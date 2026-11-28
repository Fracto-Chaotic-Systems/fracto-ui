import {
  component_publication_log_url,
  load_current_publication,
} from "../../utils/render/ComponentRuntimePackage.js";

// Play follows the grass strip's latest publish decision (its publication log on
// the asset server). Authoring saves never move it; publishing does.
export const PLAY_GRASS_RELEASE = {
  key: "grass-strip",
  variant: "ladybug-zoomies",
};

export const load_play_grass_publication = (signal, request) =>
  load_current_publication(
    component_publication_log_url(PLAY_GRASS_RELEASE.key),
    signal,
    request,
  );
