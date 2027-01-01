/**
 * One docent's hand, large, with its bones over it, to be taken hold of (root docs/pose-editor-plan.md). The hand is
 * held as for signing, in front of the shoulder (SigningArm.js). The figure is the docent of the game itself, so what one sees is what the game shows.
 *
 * A point that is pulled takes along what lies before it (`reach`); a joint that is clicked shows rings to turn it by.
 * Pulled at a knuckle, the hand bends at the wrist; the wrist has rings of its own, and one more, to turn it with the forearm.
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
import { create_ghost } from "./DocentGhost.js";
import { motion_at, seconds_of, tip_of } from "./HandMotion.js";
import {
  DIGITS,
  axes_of,
  lie_on,
  limits_of,
  place_finger,
  pose_hand,
  pull_to,
  reach,
  reach_wrist,
  slide_to,
  swap_arms,
  turn_wrist,
  turned_to,
  wrist_axes,
  wrist_turn,
} from "./HandPose.js";
import {
  ARM_LIMITS,
  centimetre_of,
  from_character,
  raise_to_sign,
  to_hand_from_shoulder,
} from "./SigningArm.js";

const RAISED = 43 / 30; // seconds into "raise_hand": the hand is up, its palm to whoever looks
const GRAB = 15; // pixels round a point
const FINE = 0.2; // of the way of the pointer, with Shift
const TURN = 0.45; // degrees for each pixel along a ring that is seen from its edge
const RING = 0.017; // metres
const WRIST_RING = 0.045;
const WRIST = "wrist"; // as the name of a finger, with one joint, 0
const MOMENT = 1 / 30; // seconds from one dot of a path to the next
const DOTS = 330;
const AFTER = 500; // ms that a played letter stays at its end
const COLOURS = {
  bone: 0x14323a,
  point: 0xffffff,
  chosen: 0xffb020,
  bend: 0xd8452e,
  aside: 0x2c6fd1,
  turn: 0x2f9e5b,
  path: 0xb0561f,
};
/** From where one looks: `room` as the one who reads it or the one who signs, else in the axes of the hand. */
export const VIEWS = {
  reader: { room: [0, 0.05, 1] },
  signer: { room: [0, 0.35, -1] },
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
    ghost = null, // of the docent, where it would stand before the hand
    side = "r",
    shape = null,
    chosen = null, // { finger, joint }: 0 to 2, 3 the tip
    near = null, // what the pointer is over
    held = null, // what is being pulled
    bones_shown = true,
    touching = true,
    looked = false,
    view_now = "reader",
    path_of = null, // the whole letter, whose path is shown
    playing = null; // { at: (seconds) => { wrist, arm }, seconds, since, done }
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
  // the forearm, and from the wrist to the knuckles
  const frame_bars = ["forearm", ...DIGITS.slice(1)].map((name) => {
    const bar = new THREE.Mesh(stick, bar_colour);
    bar.renderOrder = 10;
    over.add(bar);
    return { name, bar };
  });
  {
    const edge = new THREE.Mesh(ball, edge_colour),
      point = new THREE.Mesh(ball, point_colour);
    edge.renderOrder = 11;
    point.renderOrder = 12;
    over.add(edge, point);
    marks.set(`${WRIST} 0`, { finger: WRIST, joint: 0, edge, point });
  }
  // the way of the tip that draws, a dot for every moment: where they are close it is slow
  const dots = new THREE.InstancedMesh(ball, plain(COLOURS.path, 0.8), DOTS);
  dots.renderOrder = 9;
  dots.count = 0;
  dots.frustumCulled = false;
  scene.add(dots);
  /** Of a ring the far half is pale: otherwise two that stand square to each other can look the same. */
  const far_half_pale = (material) => {
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("void main() {", "varying float nearer;\nvoid main() {")
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>
          nearer = (mvPosition.z - modelViewMatrix[3].z) / length(modelMatrix[0].xyz);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {", "varying float nearer;\nvoid main() {")
        .replace(
          "#include <opaque_fragment>",
          `#include <opaque_fragment>
          gl_FragColor.a *= mix(0.16, 1.0, smoothstep(-0.12, 0.04, nearer));`,
        );
    };
    return material;
  };
  const torus = new THREE.TorusGeometry(1, 0.025, 10, 96),
    slim = new THREE.TorusGeometry(1, 0.065, 10, 72),
    rings = ["bend", "aside", "turn"].map((name, angle) => {
      const mesh = new THREE.Mesh(
        slim,
        far_half_pale(plain(COLOURS[name], 0.9)),
      );
      mesh.renderOrder = 13;
      mesh.visible = false;
      over.add(mesh);
      return { name, angle, mesh };
    });
  own.push(torus, slim);

  // -- from the axes of the hand to the room, and back
  const to_room = new THREE.Matrix4(),
    from_room = new THREE.Matrix4(),
    // the same for the hand as it would be with a straight wrist
    base_to_room = new THREE.Matrix4(),
    room_to_base = new THREE.Matrix4();
  const vector = (p) => new THREE.Vector3(...p);
  const in_room = (p) => vector(p).applyMatrix4(to_room);
  const in_base = (p) => vector(p).applyMatrix4(base_to_room);
  const hand = () => character.body.hands[side];
  function place(wrist) {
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
    base_to_room
      .copy(to_room)
      .multiply(
        new THREE.Matrix4().makeRotationFromQuaternion(
          new THREE.Quaternion(...wrist_turn(wrist)).invert(),
        ),
      );
    room_to_base.copy(base_to_room).invert();
  }
  /** Can this point be pulled? With a knuckle of a finger the whole hand is pulled, at the wrist. */
  const pulls_hand = ({ finger, joint }) =>
    !joint && finger !== WRIST && finger !== "thumb";
  /** With the wrist the whole hand is moved, as it stands; the arm follows. */
  const pulls_arm = ({ finger, joint }) => finger === WRIST && !joint;
  const pulls = (what) => what.joint > 0 || pulls_hand(what) || pulls_arm(what);
  /** From the shoulder to the wrist, in the room; `now`: how far the hand is from its usual place. */
  const from_shoulder = (now) =>
    vector(to_hand_from_shoulder(character.body, side, now))
      .applyMatrix4(character.root.matrixWorld)
      .sub(
        new THREE.Vector3().setFromMatrixPosition(character.root.matrixWorld),
      );
  /** Where the tip that draws goes while the letter moves. */
  function lay_path() {
    dots.count = 0;
    if (!character || !shape?.motion || !path_of) return;
    const here = from_shoulder(shape.arm),
      last = seconds_of(path_of),
      count = Math.min(DOTS, Math.floor(last / MOMENT) + 1);
    for (let i = 0; i < count; i++) {
      const now = motion_at(path_of, i * MOMENT),
        at = in_base(tip_of(hand(), path_of, now.wrist))
          .add(from_shoulder(now.arm))
          .sub(here);
      dots.setMatrixAt(
        i,
        new THREE.Matrix4().makeScale(0.0011, 0.0011, 0.0011).setPosition(at),
      );
    }
    dots.count = count;
    dots.instanceMatrix.needsUpdate = true;
  }

  function pose(moment = shape) {
    if (!character || !shape) return;
    const now = pose_at(character.body, layer, RAISED);
    if (side === "l") swap_arms(character.body, now.turns);
    const lean = raise_to_sign(character.body, side, now, moment.arm);
    pose_hand(
      character.body,
      side,
      { ...shape, wrist: moment.wrist },
      now.turns,
      lean,
    );
    character.refresh();
    character.show(now, {}, 0);
    place(moment.wrist);
  }
  function play_on() {
    const seconds = (performance.now() - playing.since) / 1000;
    if (seconds > playing.seconds + AFTER / 1000) {
      stop();
      return;
    }
    pose(playing.at(Math.min(seconds, playing.seconds)));
    wake();
  }
  function stop() {
    if (!playing) return;
    const { done } = playing;
    playing = null;
    pose();
    done?.();
    wake();
  }
  const ring_size = () => (chosen?.finger === WRIST ? WRIST_RING : RING);
  function put_ring(mesh, angle, axis, axes_to_room) {
    mesh.userData.axis = axis.transformDirection(axes_to_room).normalize();
    mesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      mesh.userData.axis,
    );
    mesh.material.opacity =
      (held ?? near)?.ring === angle ? 1 : held ? 0.35 : 0.75;
  }
  function draw() {
    controls.update();
    if (playing) play_on();
    dots.visible = !playing;
    if (character && shape) {
      over.visible = bones_shown && !playing;
      const points = Object.fromEntries(
        DIGITS.map((name) => [
          name,
          place_finger(hand(), name, shape.fingers[name]).points.map(in_room),
        ]),
      );
      ghost.update(
        camera,
        [in_room([0, 0, 0]), ...Object.values(points).flat()].map((at) =>
          at.toArray(),
        ),
      );
      const pixel =
        (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) /
        (canvas.clientHeight || 1); // metres at a metre
      points[WRIST] = [in_room([0, 0, 0])];
      const lay_bar = (bar, a, b) => {
        const wide = 1.6 * pixel * camera.position.distanceTo(a);
        bar.position.copy(a).add(b).multiplyScalar(0.5);
        bar.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          b.clone().sub(a).normalize(),
        );
        bar.scale.set(wide, a.distanceTo(b), wide);
      };
      for (const { finger, i, bar } of bars)
        lay_bar(bar, points[finger][i], points[finger][i + 1]);
      const elbow = new THREE.Vector3().setFromMatrixPosition(
        character.bones[character.body.joint[`lowerarm_${side}`]].matrixWorld,
      );
      for (const { name, bar } of frame_bars)
        lay_bar(
          bar,
          points[WRIST][0],
          name === "forearm" ? elbow : points[name][0],
        );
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
      const of_wrist = chosen?.finger === WRIST,
        // while one is turned they stand still
        its = of_wrist && wrist_axes(held?.start ?? shape.wrist);
      for (const { name, angle, mesh } of rings) {
        mesh.geometry = of_wrist ? torus : slim;
        mesh.scale.setScalar(ring_size());
        if (of_wrist) {
          mesh.visible = true;
          mesh.position.copy(points[WRIST][0]);
          put_ring(mesh, angle, vector(its[angle]), base_to_room);
          continue;
        }
        if (name === "turn") {
          mesh.visible = false;
          continue;
        }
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
        put_ring(mesh, angle, vector(axes[name]), to_room);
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
    if (!character || !bones_shown || playing) return null;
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
    let ring = null,
      off = 7; // pixels
    for (const { mesh, angle } of rings) {
      if (!mesh.visible) continue;
      const middle = camera.position.distanceTo(mesh.position);
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * 2 * Math.PI,
          place_ = mesh.localToWorld(
            new THREE.Vector3(Math.cos(a), Math.sin(a), 0),
          );
        // only its near half is taken hold of
        if (camera.position.distanceTo(place_) > middle + 0.1 * ring_size())
          continue;
        const [x, y] = on_screen(place_),
          d = Math.hypot(x - at[0], y - at[1]);
        if (d < off) {
          off = d;
          ring = { ring: angle };
        }
      }
    }
    if (ring) return ring;
    return best;
  }
  const same = (a, b) =>
    a?.finger === b?.finger && a?.joint === b?.joint && a?.ring === b?.ring;

  const with_finger = (name, angles) => ({
    ...shape,
    fingers: { ...shape.fingers, [name]: angles },
  });
  function pull(at) {
    const { finger, joint } = held;
    if (pulls_arm(held)) {
      // over a plane that faces the viewer
      const { ray } = ray_at([at[0] + held.off[0], at[1] + held.off[1]]),
        wrist = in_room([0, 0, 0]),
        plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
          camera.getWorldDirection(new THREE.Vector3()),
          wrist,
        ),
        to = ray.intersectPlane(plane, new THREE.Vector3());
      if (!to) return shape;
      const by = from_character(
          side,
          to
            .sub(wrist)
            .applyQuaternion(character.root.quaternion.clone().invert())
            .toArray(),
        ),
        size = centimetre_of(character.body, side);
      return {
        ...shape,
        arm: shape.arm.map((x, k) => clamp(x + by[k] / size, ARM_LIMITS[k])),
      };
    }
    const whole = pulls_hand(held),
      into = whole ? room_to_base : from_room,
      ray = ray_at([at[0] + held.off[0], at[1] + held.off[1]]).ray,
      from = ray.origin.clone().applyMatrix4(into),
      along = ray.direction.clone().transformDirection(into);
    if (whole)
      return {
        ...shape,
        wrist: reach_wrist(
          shape.wrist,
          place_finger(hand(), finger, shape.fingers[finger]).points[0],
          { from: from.toArray(), along: along.toArray() },
        ),
      };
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
      const near_side = mesh.position
          .clone()
          .addScaledVector(sight, -ring_size()),
        going = axis.clone().cross(sight).negate().multiplyScalar(ring_size()),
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
    held.angle = held.angle + by * held.fine;
    if (finger === WRIST)
      return {
        ...shape,
        wrist: turn_wrist(held.start, held.ring, held.angle),
      };
    const limits = limits_of(hand(), finger, joint, known)[held.ring];
    let next = turned_to(
      hand(),
      finger,
      shape.fingers[finger],
      joint,
      held.ring,
      clamp(held.angle, limits),
    );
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
    if (what.ring !== undefined && chosen.finger === WRIST) {
      held.start = shape.wrist;
      held.angle = 0;
    } else if (what.ring !== undefined)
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

  function look(view = "reader") {
    view_now = view;
    if (!character || !shape) return;
    const { room } = VIEWS[view],
      middle = room ? in_base([0.07, 0, 0]) : in_room([0.085, 0.012, 0]),
      way = room
        ? vector(room)
        : vector(VIEWS[view]).transformDirection(to_room),
      up = new THREE.Vector3(0, 1, 0);
    // along the fingers the view would stand on its head
    if (Math.abs(way.dot(up)) > 0.98) way.x += 0.05;
    const wide = room ? 0.34 : 0.27, // metres that are to be seen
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
      ghost?.dispose();
      ghost = create_ghost(character, side, scene.background);
      scene.add(character.root);
      was?.dispose();
      pose();
      lay_path();
      if (!looked || was) look(view_now);
      wake();
    },
    /** `path`: the whole letter, if it moves; `next` has wrist and arm of the position one sees. */
    set_shape(next, path = null) {
      shape = next;
      path_of = path;
      if (!playing) pose();
      lay_path();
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
    /** Shows how it moves; `at(seconds)`: wrist and arm. */
    play(at, seconds, done) {
      stop();
      playing = { at, seconds, done, since: performance.now() };
      wake();
    },
    dispose() {
      disposed = true;
      if (frame !== null) cancelAnimationFrame(frame);
      watcher.disconnect();
      controls.dispose();
      ghost?.dispose();
      character?.dispose();
      materials.dispose?.();
      dots.dispose();
      for (const item of own) item.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
