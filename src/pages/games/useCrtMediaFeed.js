import { useEffect, useState } from "react";
import {
  load_media_feed,
  media_feed_url,
  media_playlist_signature,
} from "../../utils/render/MediaFeed.js";

// The Game Play TV plays the `tv-screens` media feed: the media catalog's
// "tv screens" folder. It reloads periodically so media added to the folder
// appears during a long session; the playlist (and its shuffle) restarts only
// when the feed actually changes.
export const CRT_MEDIA_FEED = "tv-screens";
export const CRT_MEDIA_REFRESH_MS = 5 * 60 * 1000;
const EMPTY = { playlist: [] };

export default function useCrtMediaFeed({
  feed = CRT_MEDIA_FEED,
  refresh_ms = CRT_MEDIA_REFRESH_MS,
  load = load_media_feed,
} = {}) {
  const [content, set_content] = useState(EMPTY);
  useEffect(() => {
    const controller = new AbortController();
    let signature = null;
    const refresh = () =>
      load(media_feed_url(feed), controller.signal)
        .then((playlist) => {
          const next = media_playlist_signature(playlist);
          if (controller.signal.aborted || next === signature) return;
          signature = next;
          set_content({ playlist });
        })
        // Unavailable: keep the current playlist (initially the face and static).
        .catch(() => {});
    refresh();
    const timer = setInterval(refresh, refresh_ms);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [feed, refresh_ms, load]);
  return content;
}
