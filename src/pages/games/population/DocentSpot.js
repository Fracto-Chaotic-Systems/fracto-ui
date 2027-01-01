/**
 * A soft, warm spotlight on one docent, as long as the player speaks with it. It comes from above, over the player's shoulder, so that
 * the face is lit and the wall behind is not. It is there from the beginning, dark: another number of lights would mean new
 * shaders for everything.
 */
import * as THREE from "three";
import { PEDESTAL_HEIGHT } from "../pedestal/Pedestal.js";

const WARM = 0xffe3bd;
const STRENGTH = 11;
const COMES = 1; // seconds
const GOES = 0.8;
const FROM = { before: 1.35, high: 2.75 }; // metres from the pedestal towards the player, and over its floor
const AT = 0.62; // of the docent's height: what it is aimed at
const WIDE = 0.3; // radians from the middle of the light to its edge

const smooth = (t) => t * t * (3 - 2 * t);

export function create_docent_spot() {
  const light = new THREE.SpotLight(WARM, 0, 0, WIDE, 1, 2),
    root = new THREE.Group();
  root.add(light, light.target);
  let lit = null, // whom it is on, or was until now
    much = 0;
  return {
    root,
    /** `docent`: { id, place, height } to be lit, or null. */
    update(delta, docent) {
      if (docent && docent.id !== lit) {
        // one goes out before the next comes
        if (much > 0) docent = null;
        else {
          const { x, y, z, turn = 0 } = docent.place;
          lit = docent.id;
          light.target.position.set(
            x,
            y + PEDESTAL_HEIGHT + docent.height * AT,
            z,
          );
          light.position.set(
            x + Math.sin(turn) * FROM.before,
            y + FROM.high,
            z + Math.cos(turn) * FROM.before,
          );
        }
      }
      much = THREE.MathUtils.clamp(
        much + delta * (docent ? 1 / COMES : -1 / GOES),
        0,
        1,
      );
      if (much === 0) lit = docent?.id ?? null;
      light.intensity = STRENGTH * smooth(much);
    },
    off() {
      much = light.intensity = 0;
      lit = null;
    },
    dispose() {
      light.dispose();
      root.removeFromParent();
    },
  };
}
