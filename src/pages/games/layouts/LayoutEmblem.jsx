import AppText from "../../../AppText.jsx";
import { LAYOUTS_TEXT } from "../../../text/GamesText.jsx";
import FractoRasterImage from "../../../utils/render/FractoRasterImage.jsx";
import PointsOrbitalPanel from "../../study/points/PointsOrbitalPanel.jsx";
import { emblem_destination } from "./LayoutEmblemDestination.js";

const RENDER_SIZE_PX = 400;

/**
 * The detail of one emblem: the rendering of its destination on the complex plane, the
 * Julia set of its core point and the animated orbital of that point. The Julia set and
 * the orbital are the Study pages' own components (points, orbital circuitry), given the
 * emblem's core point in place of a stored bailiwick.
 */
export default function LayoutEmblem({ layout, number, emblem }) {
  const text = (key) => AppText.get(LAYOUTS_TEXT[key]);
  const destination = emblem_destination(layout, number, emblem);
  const { focal_point, scope } = destination.display_settings;
  return (
    <div>
      <h3>{text("rendering")}</h3>
      <FractoRasterImage
        key={destination.id}
        width_px={RENDER_SIZE_PX}
        focal_point={focal_point}
        scope={scope}
      />
      <h3>{text("julia_and_orbital")}</h3>
      <PointsOrbitalPanel
        key={destination.id}
        selected_minibrot={destination}
        selected_orbital={null}
      />
    </div>
  );
}
