/** The floor a team stands on: stone tiers and strips of carpet (`TeamStage.js`). */
import * as THREE from "three";

export const PILE = 0.006; // metres the carpet stands above the stone
const BEHIND = 0.6; // metres of floor behind the last pedestals, as to the wall

/** Fine tufts, as light and dark; no picture has to be loaded. */
function tufts() {
  const size = 128,
    data = new Uint8Array(size * size * 4);
  let seed = 7;
  for (let i = 0; i < size * size; i++) {
    seed = (seed * 16807) % 2147483647;
    const value = 205 + (seed % 51);
    data.set([value, value, value, 255], i * 4);
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export function create_stage_floor() {
  const root = new THREE.Group(),
    stone = new THREE.MeshStandardMaterial({ color: 0xaeb7b6, roughness: 1 }),
    grain = tufts(),
    carpet = new THREE.MeshStandardMaterial({
      map: grain,
      bumpMap: grain,
      bumpScale: 2,
      roughness: 1,
    }),
    border = new THREE.MeshStandardMaterial({ map: grain, roughness: 1 });
  const slab = (material, wide, y0, y1, z0, z1, x = 0) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(wide, y1 - y0, z1 - z0),
      material,
    );
    mesh.position.set(x, (y0 + y1) / 2, (z0 + z1) / 2);
    root.add(mesh);
    return mesh;
  };
  const strip = (material, wide, y, z, deep) => {
    const { attributes } = slab(
      material,
      wide,
      y,
      y + PILE,
      z - deep / 2,
      z + deep / 2,
    ).geometry;
    for (let i = 0; i < attributes.uv.count; i++)
      attributes.uv.setXY(
        i,
        attributes.position.getX(i) * 3,
        attributes.position.getZ(i) * 3,
      );
  };
  const clear = () => {
    for (const part of [...root.children]) {
      part.geometry.dispose();
      part.removeFromParent();
    }
  };
  return {
    root,
    /** `hue`: degrees, the colour of the world. */
    lay(lines, wide, hue) {
      clear();
      if (!lines.length) return;
      carpet.color.setHSL(hue / 360, 0.62, 0.27);
      border.color.setHSL(hue / 360, 0.65, 0.12);
      const back = lines.at(-1).z - BEHIND;
      for (const { y, edge, carpet: path } of lines) {
        if (edge !== null) slab(stone, wide, -0.01, y, back, edge);
        strip(border, wide, y, path.z, path.width);
        strip(carpet, wide - 0.08, y + 0.001, path.z, path.width - 0.08);
      }
    },
    dispose() {
      clear();
      for (const item of [stone, grain, carpet, border]) item.dispose();
    },
  };
}
