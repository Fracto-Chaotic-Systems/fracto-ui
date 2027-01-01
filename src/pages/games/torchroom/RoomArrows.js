/**
 * The arrows of `RoomGuide.js` in the room: those ahead lie on the carpet, those at a turning float upright, facing the player,
 * before everything else. They shine by themselves, as the room can be dark, and come and go softly.
 */
import * as THREE from "three";

const PIXELS = 256;
const SIZE = { ahead: 0.62, round: 0.42, turn: 0.42, back: 0.42 }; // metres
const HIGH = { ahead: 0.03, round: 0.34, turn: 0.72, back: 0.6 }; // metres over the floor
const SEEN = { ahead: 0.8, round: 0.92, turn: 0.92, back: 0.92 }; // how solid
const FADE = 0.22; // seconds
const REACH = { mouse: 26, touch: 38 }; // pixels from the middle that count as on it, at least

// Lines on a square from -1 to 1, up is the way: a chevron; past something, on its right; a bend to the right; round and back.
const DRAWN = {
  ahead: (pen) => {
    pen.moveTo(-0.62, 0.34);
    pen.lineTo(0, -0.34);
    pen.lineTo(0.62, 0.34);
  },
  round: (pen) => {
    pen.moveTo(-0.3, 0.7);
    pen.bezierCurveTo(-0.3, 0.3, 0.34, 0.45, 0.34, 0.08);
    pen.bezierCurveTo(0.34, -0.25, -0.3, -0.1, -0.3, -0.62);
    pen.moveTo(-0.64, -0.3);
    pen.lineTo(-0.3, -0.66);
    pen.lineTo(0.04, -0.3);
  },
  turn: (pen) => {
    pen.moveTo(-0.5, 0.66);
    pen.lineTo(-0.5, 0.1);
    pen.quadraticCurveTo(-0.5, -0.24, -0.16, -0.24);
    pen.lineTo(0.6, -0.24);
    pen.moveTo(0.22, -0.62);
    pen.lineTo(0.62, -0.24);
    pen.lineTo(0.22, 0.14);
  },
  back: (pen) => {
    pen.moveTo(0.46, 0.62);
    pen.lineTo(0.46, -0.1);
    pen.arc(0.04, -0.1, 0.42, 0, Math.PI, true);
    pen.lineTo(-0.38, 0.5);
    pen.moveTo(-0.72, 0.18);
    pen.lineTo(-0.38, 0.54);
    pen.lineTo(-0.04, 0.18);
  },
};

function draw(kind) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PIXELS;
  const pen = canvas.getContext("2d");
  pen.translate(PIXELS / 2, PIXELS / 2);
  pen.scale(PIXELS / 2, PIXELS / 2);
  pen.lineCap = pen.lineJoin = "round";
  // a dark rim, so that it is seen on any carpet
  for (const [width, colour] of [
    [0.42, "rgba(0, 0, 0, 0.3)"],
    [0.34, "rgba(0, 0, 0, 0.5)"],
    [0.22, "#ffffff"],
  ]) {
    pen.beginPath();
    DRAWN[kind](pen);
    pen.lineWidth = width;
    pen.strokeStyle = colour;
    pen.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** `get_arrows()`: those to be seen now; `choose(arrow)`. */
export function create_room_arrows({ get_arrows, choose }) {
  const root = new THREE.Group(),
    plane = new THREE.PlaneGeometry(1, 1),
    textures = Object.fromEntries(
      Object.keys(DRAWN).map((kind) => [kind, draw(kind)]),
    ),
    there = new Map(), // key → { mesh, arrow, seen, wanted }
    spot = new THREE.Vector3();
  root.name = "arrows";
  let pointer = null, // { x, y, touch }, in pixels of the picture
    last = null; // { camera, width, height }

  const make = (arrow) => {
    const { kind } = arrow,
      floats = kind !== "ahead",
      mesh = new THREE.Mesh(
        plane,
        new THREE.MeshBasicMaterial({
          map: textures[kind],
          transparent: true,
          opacity: 0,
          depthWrite: false,
          depthTest: !floats,
          side: THREE.DoubleSide,
          toneMapped: false,
        }),
      );
    mesh.renderOrder = floats ? 20 : 10;
    root.add(mesh);
    return { mesh, seen: 0 };
  };
  /** In a narrow picture, as on a phone, what floats a little outside moves in. */
  function keep_in(camera, position, size) {
    spot.copy(position).applyMatrix4(camera.matrixWorldInverse);
    const flat = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)),
      most = Math.max(0, -spot.z * flat * camera.aspect - size * 0.6),
      away = Math.abs(spot.x);
    if (spot.z > -0.3 || away <= most || away > 2.5 * most + size) return;
    spot.x = Math.sign(spot.x) * most;
    position.copy(spot.applyMatrix4(camera.matrixWorld));
  }
  /** The arrow at a place of the picture, in pixels: the nearest within reach. */
  function at_point({ x, y, touch }) {
    if (!last) return null;
    const { camera, width, height } = last,
      focal = height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    let best = null,
      least = 1;
    for (const { mesh, arrow, wanted } of there.values()) {
      if (!wanted) continue;
      const far = camera.position.distanceTo(mesh.position);
      spot.copy(mesh.position).project(camera);
      if (spot.z > 1) continue;
      const away = Math.hypot(
          ((spot.x + 1) / 2) * width - x,
          ((1 - spot.y) / 2) * height - y,
        ),
        reach = Math.max(
          REACH[touch ? "touch" : "mouse"],
          (focal * SIZE[arrow.kind] * 0.6) / far,
        );
      if (away / reach < least) {
        least = away / reach;
        best = arrow;
      }
    }
    return best;
  }

  return {
    root,
    /** Before a picture is drawn from `camera`, `width` by `height` pixels of the page. */
    update(delta, camera, width, height) {
      last = { camera, width, height };
      const now = new Map(get_arrows().map((arrow) => [arrow.key, arrow]));
      for (const [key, arrow] of now) {
        if (!there.has(key)) there.set(key, make(arrow));
        there.get(key).arrow = arrow;
      }
      camera.updateMatrixWorld();
      const under = pointer && at_point(pointer);
      for (const [key, one] of there) {
        const { mesh, arrow } = one,
          { kind, at, y, way, side } = arrow,
          lit = under?.key === key;
        one.wanted = now.has(key);
        one.seen = THREE.MathUtils.clamp(
          one.seen + ((one.wanted ? 1 : -1) * delta) / FADE,
          0,
          1,
        );
        if (!one.wanted && one.seen === 0) {
          mesh.removeFromParent();
          mesh.material.dispose();
          there.delete(key);
          continue;
        }
        mesh.position.set(at[0], y + HIGH[kind], at[1]);
        const size = SIZE[kind] * (lit ? 1.15 : 1);
        mesh.scale.set(side === "left" ? -size : size, size, 1);
        if (kind === "ahead")
          mesh.rotation.set(
            -Math.PI / 2,
            Math.atan2(-way[0], -way[1]),
            0,
            "YXZ",
          );
        else {
          mesh.quaternion.copy(camera.quaternion);
          keep_in(camera, mesh.position, size);
        }
        // the nearest is the plainest
        const far = Math.hypot(
            at[0] - camera.position.x,
            at[1] - camera.position.z,
          ),
          dim = kind === "ahead" ? Math.max(0.45, 1 - far * 0.07) : 1;
        mesh.material.opacity = one.seen * (lit ? 1 : SEEN[kind] * dim);
      }
      return under;
    },
    /** Where the pointer is, in pixels; null: nowhere. */
    point(at) {
      pointer = at;
    },
    /** A click or touch there; whether it was on an arrow. */
    tap(at) {
      const arrow = at_point(at);
      if (!arrow) return false;
      choose(arrow);
      return true;
    },
    dispose() {
      for (const { mesh } of there.values()) mesh.material.dispose();
      there.clear();
      plane.dispose();
      for (const texture of Object.values(textures)) texture.dispose();
      root.removeFromParent();
    },
  };
}
