import { useEffect } from "react";
import styled from "styled-components";
import AppText from "../../AppText.jsx";
import { INVENTORY_TEXT } from "../../text/GamesText.jsx";
import { InventoryViewport } from "./InventoryStyles.jsx";
import { inventory_file_url } from "./InventoryModelLoader.js";

const text = (key) => AppText.get(INVENTORY_TEXT[key]);
const MediaFrame = styled(InventoryViewport)`
  display: flex;
  align-items: center;
  justify-content: center;
  background: #20262a;
  img,
  video {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
  }
  audio {
    width: 90%;
  }
`;

/**
 * Preview for media catalog records: the record's runtime file shown with the
 * browser's own image, video or audio element, from the same catalog file route
 * as 3D previews. Reports "ready" or "media_error" like the 3D preview.
 */
export default function InventoryMediaPreview({ asset, retry, on_status }) {
  const type = asset.media?.type;
  // Loading is set by the page on selection and retry; a cached image can load
  // before an effect runs, so only a record without media facts is reported here.
  useEffect(() => {
    if (!type) on_status("media_error");
  }, [asset, retry, type, on_status]);
  if (!type) return <MediaFrame />;
  const source = inventory_file_url(asset, asset.model);
  const ready = () => on_status("ready");
  const failed = () => on_status("media_error");
  const label = text("media_view").replace("{name}", asset.name);
  return (
    <MediaFrame key={`${asset.id}:${retry}`}>
      {type === "image" ? (
        <img src={source} alt={label} onLoad={ready} onError={failed} />
      ) : type === "video" ? (
        <video
          src={source}
          aria-label={label}
          controls
          muted
          loop
          playsInline
          preload="metadata"
          onLoadedMetadata={ready}
          onError={failed}
        />
      ) : (
        <audio
          src={source}
          aria-label={label}
          controls
          preload="metadata"
          onLoadedMetadata={ready}
          onError={failed}
        />
      )}
    </MediaFrame>
  );
}

const seconds = (value) =>
  value >= 60
    ? `${Math.floor(value / 60)}:${String(Math.round(value % 60)).padStart(2, "0")}`
    : `${Math.round(value * 10) / 10} s`;

/** Measured facts of a media record, shown where 3D records show preview controls. */
export function InventoryMediaFacts({ asset }) {
  const media = asset.media;
  if (!media) return null;
  const facts = [
    text(`media_${media.type}`),
    media.format.toUpperCase(),
    media.width && media.height ? `${media.width} × ${media.height}` : null,
    media.duration_s ? seconds(media.duration_s) : null,
    media.frame_rate ? `${Math.round(media.frame_rate * 100) / 100} fps` : null,
    media.video_codec,
    media.audio_codec
      ? text("media_audio_codec").replace("{codec}", media.audio_codec)
      : media.type === "video"
        ? text("media_silent")
        : null,
  ].filter(Boolean);
  return <p>{facts.join(" · ")}</p>;
}
