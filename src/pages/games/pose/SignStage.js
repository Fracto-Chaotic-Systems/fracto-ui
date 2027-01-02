/**
 * A docent from the hips up, signing (SignPose.js). Its wrists can be taken hold of: pulled, a hand goes along, over a plane that
 * faces the viewer; the chosen hand has the three rings of the letters (HandStage.js), to turn it. The stage keeps no sign of its
 * own: it is told one (`set_sign`), and says what a pull would make of it (`on_hand`).
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  create_character,
  create_kit_materials,
} from "../population/KitCharacter.js";
import { pose_at } from "../population/KitMovement.js";
import { set_light } from "../population/PopulationEffects.js";
import { turn_wrist, wrist_axes, wrist_turn } from "./HandPose.js";
import { SIGN_WRIST, prepare_sign, pulled, spots_of } from "./SignPose.js";

const GRAB = 18; // pixels round a wrist
const FINE = 0.2; // of the way of the pointer, with Shift
const RING = 0.075; // metres
const TURN = 0.45; // degrees for each pixel along a ring that is seen from its edge
const AFTER = 0.25; // seconds that it stands at ease after it was played
const COLOURS = {
  edge: 0x14323a,
  point: 0xffffff,
  chosen: 0xffb020,
  rings: [0xd8452e, 0x2c6fd1, 0x2f9e5b],
};
/** From where one looks, seen from the chest. */
export const SIGN_VIEWS = {
  reader: [0, 0.03, 1],
  half: [0.75, 0.12, 1],
  side: [1, 0.05, 0.05],
  above: [0, 1.1, 0.8],
  signer: [0, 0.45, -1],
};
const vector = (p) => new THREE.Vector3(...p);

export function create_sign_stage(
  host,
  {
    kit,
    file_url,
    rest, // the movement in which it stands at ease
    label,
    on_hand, // (side, { arm } | { wrist }, "during" | "done")
    on_choose, // (side | null)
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
  const camera = new THREE.PerspectiveCamera(24, 1, 0.02, 20),
    controls = new OrbitControls(camera, canvas);
  controls.minDistance = 0.4;
  controls.maxDistance = 6;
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
    base = null, // the docent at ease
    spots = null,
    shapes = {},
    sign = null, // { pose, face, movement, manner }
    position = 0,
    made = null, // what the sign makes of this docent
    chosen = null,
    near = null,
    held = null,
    handles = true,
    looked = null,
    playing = null; // { since, done, again }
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
  const own = [];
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
  const over = new THREE.Group(),
    ball = new THREE.SphereGeometry(1, 20, 14),
    torus = new THREE.TorusGeometry(1, 0.022, 10, 96),
    point_colour = plain(COLOURS.point),
    chosen_colour = plain(COLOURS.chosen),
    edge_colour = plain(COLOURS.edge);
  own.push(ball, torus);
  scene.add(over);
  const marks = Object.fromEntries(
    ["r", "l"].map((side) => {
      const edge = new THREE.Mesh(ball, edge_colour),
        point = new THREE.Mesh(ball, point_colour);
      edge.renderOrder = 11;
      point.renderOrder = 12;
      over.add(edge, point);
      return [side, { edge, point, at: null }];
    }),
  );
  const rings = COLOURS.rings.map((colour) => {
    const mesh = new THREE.Mesh(torus, plain(colour, 0.85));
    mesh.renderOrder = 13;
    mesh.scale.setScalar(RING);
    over.add(mesh);
    return mesh;
  });

  const at_work = (side) =>
    !!sign?.pose.positions.length &&
    (side === "r" || sign.pose.left !== "none");
  const hand_now = (side) =>
    sign.pose.positions[position][
      side === "l" && sign.pose.left === "own" ? "l" : "r"
    ];
  function prepare() {
    made =
      character && sign && !(sign.pose.movement && !sign.movement)
        ? prepare_sign(character.body, base, sign.pose, {
            shapes,
            spots,
            face: sign.face,
            movement: sign.movement,
            manner: sign.manner,
          })
        : null;
    pose();
  }
  function show(now) {
    character.refresh();
    character.show(now, {}, 0);
    character.root.updateMatrixWorld(true);
  }
  function pose() {
    if (!character || playing) return;
    show(made ? made.at(sign.pose.positions[position]?.at) : base);
  }
  /** From the axes of a hand that stands upright to the room. */
  function base_to_room(side) {
    const { body } = character,
      j = body.joint[`hand_${side}`];
    return character.bones[j].matrixWorld
      .clone()
      .multiply(
        new THREE.Matrix4().makeRotationFromQuaternion(
          new THREE.Quaternion(...body.rest[j]).invert(),
        ),
      )
      .multiply(
        new THREE.Matrix4().makeBasis(
          ...body.hands[side].axes.map((a) => vector(a)),
        ),
      )
      .multiply(
        new THREE.Matrix4().makeRotationFromQuaternion(
          new THREE.Quaternion(...wrist_turn(hand_now(side).wrist)).invert(),
        ),
      );
  }
  const wrist_at = (side) =>
    new THREE.Vector3().setFromMatrixPosition(
      character.bones[character.body.joint[`hand_${side}`]].matrixWorld,
    );

  function play_on() {
    const seconds = (performance.now() - playing.since) / 1000;
    if (seconds > made.long + AFTER) {
      if (playing.again) playing.since = performance.now();
      else return stop();
    }
    show(made.play(Math.min(seconds, made.long)));
    wake();
    return undefined;
  }
  function stop() {
    if (!playing) return;
    const { done } = playing;
    playing = null;
    pose();
    done?.();
    wake();
  }
  function draw() {
    controls.update();
    if (playing) play_on();
    over.visible = handles && !playing && !!made;
    if (over.visible) {
      const pixel =
        (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) /
        (canvas.clientHeight || 1);
      for (const [side, mark] of Object.entries(marks)) {
        const works = at_work(side);
        mark.edge.visible = mark.point.visible = works;
        mark.at = works ? wrist_at(side) : null;
        if (!works) continue;
        const size =
          pixel *
          camera.position.distanceTo(mark.at) *
          (near?.side === side || held?.side === side ? 10 : 7.5);
        mark.edge.position.copy(mark.at);
        mark.point.position.copy(mark.at);
        mark.edge.scale.setScalar(size);
        mark.point.scale.setScalar(size * 0.68);
        mark.point.material = side === chosen ? chosen_colour : point_colour;
      }
      const turning = chosen && at_work(chosen);
      const axes = turning && wrist_axes(held?.start ?? hand_now(chosen).wrist),
        to_room = turning && base_to_room(chosen);
      rings.forEach((mesh, i) => {
        mesh.visible = !!turning;
        if (!turning) return;
        mesh.userData.axis = vector(axes[i])
          .transformDirection(to_room)
          .normalize();
        mesh.userData.mirrored = to_room.determinant() < 0;
        mesh.position.copy(marks[chosen].at);
        mesh.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 0, 1),
          mesh.userData.axis,
        );
        mesh.material.opacity =
          (held ?? near)?.ring === i ? 1 : held ? 0.3 : 0.7;
      });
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
  function find(at) {
    if (!over.visible) return null;
    const off = (place) => {
      const [x, y] = on_screen(place);
      return Math.hypot(x - at[0], y - at[1]);
    };
    let best = null,
      far = GRAB;
    for (const [side, mark] of Object.entries(marks))
      if (mark.at && off(mark.at) < far) {
        far = off(mark.at);
        best = { side };
      }
    if (best) return best;
    far = 7;
    rings.forEach((mesh, ring) => {
      if (!mesh.visible) return;
      const middle = camera.position.distanceTo(mesh.position);
      for (let i = 0; i < 72; i++) {
        const a = (i / 36) * Math.PI,
          place = mesh.localToWorld(
            new THREE.Vector3(Math.cos(a), Math.sin(a), 0),
          );
        // only its near half is taken hold of
        if (camera.position.distanceTo(place) > middle + 0.1 * RING) continue;
        if (off(place) < far) {
          far = off(place);
          best = { side: chosen, ring };
        }
      }
    });
    return best;
  }
  function pull(at) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(
      new THREE.Vector2(
        ((at[0] + held.off[0]) / canvas.clientWidth) * 2 - 1,
        1 - ((at[1] + held.off[1]) / canvas.clientHeight) * 2,
      ),
      camera,
    );
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        camera.getWorldDirection(new THREE.Vector3()),
        held.wrist,
      ),
      to = ray.ray.intersectPlane(plane, new THREE.Vector3());
    if (!to) return null;
    const by = to
      .sub(held.wrist)
      .applyQuaternion(character.root.quaternion.clone().invert())
      .toArray();
    return { arm: pulled(character.body, held.side, held.arm, by) };
  }
  function wheel(at, was) {
    const mesh = rings[held.ring],
      { axis, mirrored } = mesh.userData,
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
      const front = mesh.position.clone().addScaledVector(sight, -RING),
        going = axis.clone().cross(sight).negate().multiplyScalar(RING),
        [ax, ay] = on_screen(front),
        [bx, by_] = on_screen(front.clone().add(going)),
        long = Math.hypot(bx - ax, by_ - ay) || 1;
      by =
        (TURN *
          ((at[0] - was[0]) * (bx - ax) + (at[1] - was[1]) * (by_ - ay))) /
        long;
    }
    held.angle += (mirrored ? -by : by) * held.fine;
    return { wrist: turn_wrist(held.start, held.ring, held.angle, SIGN_WRIST) };
  }
  const press = (event) => {
    if (event.button) return;
    if (playing) stop();
    const at = on_canvas(event),
      what = find(at);
    if (!what) return;
    controls.enabled = false;
    canvas.setPointerCapture(event.pointerId);
    held = { ...what, id: event.pointerId, was: at, moved: false, fine: 1 };
    if (what.ring !== undefined) {
      held.start = hand_now(what.side).wrist;
      held.angle = 0;
    } else {
      const [x, y] = on_screen(marks[what.side].at);
      held.off = [x - at[0], y - at[1]];
      held.at = at;
      held.wrist = marks[what.side].at.clone();
      held.arm = hand_now(what.side).arm;
    }
    wake();
  };
  const same = (a, b) => a?.side === b?.side && a?.ring === b?.ring;
  const drag = (event) => {
    const at = on_canvas(event);
    if (!held) {
      const what = event.buttons ? null : find(at);
      if (!same(what, near)) {
        near = what;
        canvas.style.cursor = what ? "grab" : "";
        wake();
      }
      return;
    }
    if (event.pointerId !== held.id) return;
    const step = [at[0] - held.was[0], at[1] - held.was[1]];
    if (!held.moved && Math.hypot(...step) < 3) return;
    held.fine = event.shiftKey ? FINE : 1;
    held.moved = true;
    let next;
    if (held.ring !== undefined) next = wheel(at, held.was);
    else {
      held.at = held.at.map((x, k) => x + step[k] * held.fine);
      next = pull(held.at);
    }
    held.was = at;
    if (next) on_hand(held.side, next, "during");
  };
  const release = (event) => {
    if (!held || event.pointerId !== held.id) return;
    const { moved, side, ring } = held;
    held = null;
    controls.enabled = true;
    if (moved) on_hand(side, {}, "done");
    else if (ring === undefined) on_choose(chosen === side ? null : side);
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

  /** All of the upper body, with room for the hands over the head and beside it. */
  function look(view = "reader") {
    looked = view;
    if (!character) return;
    const { head, joint } = character.body,
      low = head[joint.pelvis][2] - 0.07,
      high = character.height + 0.07,
      tall = high - low,
      wide = 0.72 * tall,
      // the hands are ahead of the body: seen from the side, that is where the middle is
      middle = new THREE.Vector3(0, (low + high) / 2, 0.12 * tall),
      flat = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)),
      far = Math.max(tall / 2 / flat, wide / 2 / flat / camera.aspect);
    controls.target.copy(middle);
    camera.position
      .copy(middle)
      .addScaledVector(
        vector(SIGN_VIEWS[view]).normalize(),
        far + 0.1 + 0.12 * tall,
      );
    controls.update();
    wake();
  }
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    look(looked ?? "reader");
  };
  const watcher = new ResizeObserver(resize);
  watcher.observe(host);
  resize();

  return {
    canvas,
    set_person(person) {
      const was = character;
      character = create_character(kit, materials, person);
      spots = spots_of(character.body, character.body.skin);
      base = pose_at(character.body, rest, 0);
      scene.add(character.root);
      was?.dispose();
      prepare();
      look(looked ?? "reader");
    },
    /** `known`: shapes of the hand by name. */
    set_shapes(known) {
      shapes = known;
      prepare();
      wake();
    },
    /** `next`: { pose, face, movement, manner } or null for nobody's, `movement` ready to play; `i`: the position that is seen. */
    set_sign(next, i) {
      sign = next;
      position = i;
      if (playing && !next) stop();
      prepare();
      wake();
    },
    choose(side) {
      chosen = side;
      wake();
    },
    set_handles(value) {
      handles = value;
      wake();
    },
    look,
    play(done, again = false) {
      if (!made) return;
      playing = { since: performance.now(), done, again };
      wake();
    },
    stop,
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
