/**
 * One docent's hand, large, with its bones over it, to be taken hold of: the trial of the pose editor
 * (root docs/pose-editor-plan.md, step 0). The figure is the docent of the game itself, so what one sees is what the game shows.
 *
 * A point that is pulled takes along what lies before it (`reach`); a joint that is clicked shows rings to turn it by.
 * The stage keeps no shape of its own: it is told one (`set_shape`), and says what a hand on it would make of it (`on_shape`).
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  create_character,
  create_kit_materials,
} from "../population/KitCharacter.js";
import { pose_at } from "../population/KitMovement.js";
import { set_light } from "../population/PopulationEffects.js";
import {
  DIGITS,
  axes_of,
  lie_on,
  limits_of,
  place_finger,
  pose_hand,
  pull_to,
  reach,
  slide_to,
  swap_arms,
} from "./HandPose.js";

const RAISED = 43 / 30; // seconds into "raise_hand": the hand is up, its palm to whoever looks
const GRAB = 15; // pixels round a point
const FINE = 0.2; // of the way of the pointer, with Shift
const TURN = 0.45; // degrees for each pixel along a ring that is seen from its edge
const RING = 0.017; // metres
const BESIDE = 0.115; // metres from the middle of the hand toward the head: beyond that the docent may be cut away
const COLOURS = {
  bone: 0x14323a,
  point: 0xffffff,
  chosen: 0xffb020,
  bend: 0xd8452e,
  aside: 0x2c6fd1,
};
/** From where one looks at the hand, in its own axes. */
export const VIEWS = {
  palm: [0.12, 1, 0.1],
  back: [0.12, -1, 0.1],
  thumb: [0.12, 0.1, 1],
  little: [0.12, 0.1, -1],
  tips: [1, 0.25, 0],
};

const clamp = (x, [a, b]) => Math.min(b, Math.max(a, x));

export function create_hand_stage(
  host,
  {
    kit,
    file_url,
    layer, // the movement that holds the hand up
    label,
    known, // shapes whose angles are always allowed
    on_shape, // (shape, "during" | "done")
    on_choose, // ({ finger, joint } | null)
    on_failed,
  },
) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-label", label);
  canvas.setAttribute("role", "img");
  canvas.tabIndex = 0;
  host.prepend(canvas);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  const camera = new THREE.PerspectiveCamera(24, 1, 0.01, 20),
    controls = new OrbitControls(camera, canvas);
  controls.minDistance = 0.15;
  controls.maxDistance = 4;
  const key = new THREE.DirectionalLight(),
    fill = new THREE.DirectionalLight(0xfff6ec),
    rim = new THREE.DirectionalLight(0xeef2ff),
    sky = new THREE.HemisphereLight(0xffffff, 0xf3e8dc);
  set_light({ key, fill, rim, sky, backdrop: scene.background });
  fill.position.set(-1.8, 0.2, 2.4);
  rim.position.set(-2.5, 2.2, -2);
  scene.add(sky, key, fill, rim);

  let frame = null,
    disposed = false,
    character = null,
    side = "r",
    shape = null,
    chosen = null, // { finger, joint }: 0 to 2, 3 the tip
    near = null, // what the pointer is over
    held = null, // what is being pulled
    bones_shown = true,
    touching = true,
    looked = false,
    view_now = "palm";
  const wake = () => {
    if (!disposed && frame === null)
      frame = requestAnimationFrame(() => {
        frame = null;
        if (!disposed) draw();
      });
  };
  const materials = create_kit_materials(kit, file_url, (problem) => {
    if (problem) on_failed?.("texture");
    wake();
  });

  // -- the bones, drawn over the skin
  const over = new THREE.Group(),
    ball = new THREE.SphereGeometry(1, 20, 14),
    own = [ball];
  over.renderOrder = 10;
  scene.add(over);
  const plain = (colour, opacity = 1) => {
    const material = new THREE.MeshBasicMaterial({
      color: colour,
      transparent: true,
      opacity,
      depthTest: false,
      toneMapped: false,
    });
    own.push(material);
    return material;
  };
  const marks = new Map(),
    bars = [],
    stick = new THREE.CylinderGeometry(1, 1, 1, 10);
  own.push(stick);
  const bar_colour = plain(COLOURS.bone, 0.75),
    edge_colour = plain(COLOURS.bone),
    point_colour = plain(COLOURS.point),
    chosen_colour = plain(COLOURS.chosen);
  for (const finger of DIGITS) {
    for (let i = 0; i < 3; i++) {
      const bar = new THREE.Mesh(stick, bar_colour);
      bar.renderOrder = 10;
      bars.push({ finger, i, bar });
      over.add(bar);
    }
    for (let joint = 0; joint < 4; joint++) {
      const edge = new THREE.Mesh(ball, edge_colour),
        point = new THREE.Mesh(ball, point_colour);
      edge.renderOrder = 11;
      point.renderOrder = 12;
      over.add(edge, point);
      marks.set(`${finger} ${joint}`, { finger, joint, edge, point });
    }
  }
  const torus = new THREE.TorusGeometry(RING, 0.0011, 10, 72),
    rings = ["bend", "aside"].map((name, angle) => {
      const mesh = new THREE.Mesh(torus, plain(COLOURS[name], 0.9));
      mesh.renderOrder = 13;
      mesh.visible = false;
      over.add(mesh);
      return { name, angle, mesh };
    });
  own.push(torus);

  // Seen from the side of the head, that would hide the hand. The plane is always there, and only moves: another number of
  // planes would mean new shaders.
  const cut = new THREE.Plane(new THREE.Vector3(1, 0, 0), 1e3);
  renderer.clippingPlanes = [cut];
  function clear_view() {
    const middle = in_room([0.085, 0.012, 0]),
      from_head = middle
        .clone()
        .sub(
          new THREE.Vector3().setFromMatrixPosition(
            character.bones[character.body.joint.head].matrixWorld,
          ),
        )
        .setY(0)
        .normalize();
    cut.setFromNormalAndCoplanarPoint(
      from_head,
      middle.addScaledVector(from_head, -BESIDE),
    );
    if (cut.distanceToPoint(camera.position) > 0) cut.constant = 1e3;
  }

  // -- from the axes of the hand to the room, and back
  const to_room = new THREE.Matrix4(),
    from_room = new THREE.Matrix4();
  const vector = (p) => new THREE.Vector3(...p);
  const in_room = (p) => vector(p).applyMatrix4(to_room);
  const hand = () => character.body.hands[side];
  function place() {
    const { body } = character,
      j = body.joint[`hand_${side}`],
      rest = new THREE.Quaternion(...body.rest[j]).invert();
    character.root.updateMatrixWorld(true);
    to_room
      .copy(character.bones[j].matrixWorld)
      .multiply(new THREE.Matrix4().makeRotationFromQuaternion(rest))
      .multiply(
        new THREE.Matrix4().makeBasis(...hand().axes.map((a) => vector(a))),
      );
    from_room.copy(to_room).invert();
  }
  /** Can this point be pulled? The knuckles of the fingers stay where they are; they are turned by their rings. */
  const pulls = ({ joint }) => joint > 0;

  function pose() {
    if (!character || !shape) return;
    const now = pose_at(character.body, layer, RAISED);
    if (side === "l") swap_arms(character.body, now.turns);
    pose_hand(character.body, side, shape, now.turns);
    character.refresh();
    character.show(now, {}, 0);
    place();
  }
  function draw() {
    controls.update();
    if (character && shape) {
      over.visible = bones_shown;
      clear_view();
      const points = Object.fromEntries(
        DIGITS.map((name) => [
          name,
          place_finger(hand(), name, shape.fingers[name]).points.map(in_room),
        ]),
      );
      const pixel =
        (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) /
        (canvas.clientHeight || 1); // metres at a metre
      for (const { finger, i, bar } of bars) {
        const [a, b] = [points[finger][i], points[finger][i + 1]],
          wide = 1.6 * pixel * camera.position.distanceTo(a);
        bar.position.copy(a).add(b).multiplyScalar(0.5);
        bar.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          b.clone().sub(a).normalize(),
        );
        bar.scale.set(wide, a.distanceTo(b), wide);
      }
      for (const mark of marks.values()) {
        const at = points[mark.finger][mark.joint],
          is = (other) =>
            other?.finger === mark.finger && other?.joint === mark.joint,
          size =
            pixel *
            camera.position.distanceTo(at) *
            (is(near) || is(held) ? 9 : pulls(mark) ? 6 : 4.5);
        mark.at = at;
        mark.edge.position.copy(at);
        mark.point.position.copy(at);
        mark.edge.scale.setScalar(size);
        mark.point.scale.setScalar(size * 0.68);
        mark.point.material = is(chosen) ? chosen_colour : point_colour;
      }
      const turned = chosen && chosen.joint < 3;
      for (const { name, angle, mesh } of rings) {
        const [least, most] = turned
          ? limits_of(hand(), chosen.finger, chosen.joint, known)[angle]
          : [0, 0];
        // a middle joint only bends; what one finds in a known shape beside that is no way to turn it by hand
        mesh.visible =
          !!turned &&
          most - least > 1 &&
          (angle === 0 || chosen.finger === "thumb" || chosen.joint === 0);
        if (!mesh.visible) continue;
        const axes = axes_of(
          hand(),
          chosen.finger,
          shape.fingers[chosen.finger],
          chosen.joint,
        );
        mesh.position.copy(in_room(axes.at));
        mesh.userData.axis = vector(axes[name])
          .transformDirection(to_room)
          .normalize();
        mesh.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 0, 1),
          mesh.userData.axis,
        );
        mesh.material.opacity =
          (held ?? near)?.ring === angle ? 1 : held ? 0.35 : 0.75;
      }
    }
    renderer.render(scene, camera);
  }

  // -- the pointer
  const on_canvas = (event) => {
    const box = canvas.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };
  const on_screen = (at) => {
    const p = at.clone().project(camera);
    return [
      ((p.x + 1) / 2) * canvas.clientWidth,
      ((1 - p.y) / 2) * canvas.clientHeight,
    ];
  };
  const ray_at = ([x, y]) => {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(
      new THREE.Vector2(
        (x / canvas.clientWidth) * 2 - 1,
        1 - (y / canvas.clientHeight) * 2,
      ),
      camera,
    );
    return ray;
  };
  /** What is under the pointer: a point of a finger, or a ring. */
  function find(at) {
    if (!character || !bones_shown) return null;
    let best = null,
      far = GRAB;
    for (const { finger, joint, at: place_ } of marks.values()) {
      if (!place_) continue;
      const [x, y] = on_screen(place_),
        d =
          Math.hypot(x - at[0], y - at[1]) +
          // of two behind each other, the nearer one
          40 *
            (camera.position.distanceTo(place_) -
              camera.position.distanceTo(controls.target));
      if (d < far) {
        far = d;
        best = { finger, joint };
      }
    }
    if (best && far < GRAB * 0.6) return best;
    const shown = rings.filter(({ mesh }) => mesh.visible);
    for (const { mesh, angle } of shown) {
      // near enough to the line of the ring
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * 2 * Math.PI,
          [x, y] = on_screen(
            mesh.localToWorld(
              new THREE.Vector3(RING * Math.cos(a), RING * Math.sin(a), 0),
            ),
          );
        if (Math.hypot(x - at[0], y - at[1]) < 7) return { ring: angle };
      }
    }
    return best;
  }
  const same = (a, b) =>
    a?.finger === b?.finger && a?.joint === b?.joint && a?.ring === b?.ring;

  const with_finger = (name, angles) => ({
    ...shape,
    fingers: { ...shape.fingers, [name]: angles },
  });
  function pull(at) {
    const { finger, joint } = held,
      ray = ray_at([at[0] + held.off[0], at[1] + held.off[1]]).ray,
      from = ray.origin.clone().applyMatrix4(from_room),
      along = ray.direction.clone().transformDirection(from_room);
    const line = { from: from.toArray(), along: along.toArray() },
      next = touching
        ? pull_to(hand(), finger, shape.fingers, joint, line, known)
        : reach(hand(), finger, shape.fingers[finger], joint, line, known);
    return with_finger(finger, next);
  }
  function wheel(at, was) {
    const { finger, joint } = chosen,
      { mesh } = rings[held.ring],
      { axis } = mesh.userData,
      sight = mesh.position.clone().sub(camera.position).normalize(),
      facing = axis.dot(sight),
      [cx, cy] = on_screen(mesh.position);
    let by;
    if (Math.abs(facing) > 0.35) {
      const angle = ([x, y]) => Math.atan2(y - cy, x - cx);
      by = angle(at) - angle(was);
      if (by > Math.PI) by -= 2 * Math.PI;
      if (by < -Math.PI) by += 2 * Math.PI;
      by = THREE.MathUtils.radToDeg(by) * Math.sign(facing);
    } else {
      // seen from its edge: the way its near side goes
      const near_side = mesh.position.clone().addScaledVector(sight, -RING),
        going = axis.clone().cross(sight).negate().multiplyScalar(RING),
        [ax, ay] = on_screen(near_side),
        [bx, by_] = on_screen(near_side.clone().add(going)),
        long = Math.hypot(bx - ax, by_ - ay) || 1;
      by =
        (TURN *
          ((at[0] - was[0]) * (bx - ax) + (at[1] - was[1]) * (by_ - ay))) /
        long;
    }
    // a hand seen in a mirror turns the other way
    if (to_room.determinant() < 0) by = -by;
    const limits = limits_of(hand(), finger, joint, known)[held.ring];
    held.angle = held.angle + by * held.fine;
    let next = shape.fingers[finger].map((angles) => [...angles]);
    next[joint][held.ring] = clamp(held.angle, limits);
    if (touching) next = slide_to(hand(), finger, shape.fingers, next);
    return with_finger(finger, next);
  }

  const press = (event) => {
    if (event.button || !shape) return;
    const at = on_canvas(event),
      what = find(at);
    if (!what) return;
    controls.enabled = false;
    canvas.setPointerCapture(event.pointerId);
    held = { ...what, id: event.pointerId, was: at, moved: false, fine: 1 };
    if (what.ring !== undefined)
      held.angle = shape.fingers[chosen.finger][chosen.joint][what.ring];
    else {
      const [x, y] = on_screen(marks.get(`${what.finger} ${what.joint}`).at);
      held.off = [x - at[0], y - at[1]]; // it is not always taken in the middle
      held.at = at;
    }
    wake();
  };
  const drag = (event) => {
    const at = on_canvas(event);
    if (!held) {
      const what = event.buttons ? null : find(at);
      if (!same(what, near)) {
        near = what;
        canvas.style.cursor = !what
          ? ""
          : what.ring !== undefined || pulls(what)
            ? "grab"
            : "pointer";
        wake();
      }
      return;
    }
    if (event.pointerId !== held.id) return;
    const step = [at[0] - held.was[0], at[1] - held.was[1]];
    if (!held.moved && Math.hypot(...step) < 3) return;
    held.fine = event.shiftKey ? FINE : 1;
    let next = null;
    if (held.ring !== undefined) next = wheel(at, held.was);
    else if (pulls(held)) {
      held.at = held.at.map((x, k) => x + step[k] * held.fine);
      next = pull(held.at);
    }
    held.moved = true;
    held.was = at;
    if (next) on_shape(next, "during");
  };
  const release = (event) => {
    if (!held || event.pointerId !== held.id) return;
    const { moved, ring, finger, joint } = held;
    held = null;
    controls.enabled = true;
    if (moved)
      on_shape(
        touching && joint === 3
          ? with_finger(finger, lie_on(hand(), finger, shape.fingers, known))
          : shape,
        "done",
      );
    if (!moved && ring === undefined)
      on_choose(same(chosen, { finger, joint }) ? null : { finger, joint });
    wake();
  };
  const leave = () => {
    if (held || !near) return;
    near = null;
    wake();
  };
  // before the controls of the view, so that they can be told to wait
  canvas.addEventListener("pointerdown", press, { capture: true });
  canvas.addEventListener("pointermove", drag);
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("pointerleave", leave);
  controls.addEventListener("change", wake);
  const lost = (event) => {
    event.preventDefault();
    on_failed?.("webgl");
  };
  canvas.addEventListener("webglcontextlost", lost);

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    wake();
  };
  const watcher = new ResizeObserver(resize);
  watcher.observe(host);
  resize();

  function look(view = "palm") {
    view_now = view;
    if (!character || !shape) return;
    const middle = in_room([0.085, 0.012, 0]),
      way = vector(VIEWS[view]).transformDirection(to_room),
      up = new THREE.Vector3(0, 1, 0);
    // along the fingers the view would stand on its head
    if (Math.abs(way.dot(up)) > 0.98) way.x += 0.05;
    const wide = 0.27, // metres that are to be seen
      far =
        wide /
        2 /
        Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) /
        Math.min(1, camera.aspect);
    controls.target.copy(middle);
    camera.position.copy(middle).addScaledVector(way.normalize(), far);
    controls.update();
    looked = true;
    wake();
  }

  return {
    canvas,
    /** Another docent, or its other hand. */
    set_person(person, which = "r") {
      const was = character;
      character = create_character(kit, materials, person, { faces: false });
      side = which;
      scene.add(character.root);
      was?.dispose();
      pose();
      if (!looked || was) look(view_now);
      wake();
    },
    set_shape(next) {
      shape = next;
      pose();
      if (character && !looked) look();
      wake();
    },
    choose(what) {
      chosen = what;
      wake();
    },
    set_options({ bones = bones_shown, touch = touching }) {
      bones_shown = bones;
      touching = touch;
      wake();
    },
    look,
    dispose() {
      disposed = true;
      if (frame !== null) cancelAnimationFrame(frame);
      watcher.disconnect();
      controls.dispose();
      character?.dispose();
      materials.dispose?.();
      for (const item of own) item.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
