/**
 * A docent from the hips up, signing (SignPose.js), with the bones of its upper body over it (ArmRig.js). A joint that is clicked has
 * circles to turn it by, each bright as far as the joint can go. A wrist can also be pulled, and the hand goes along, over a plane that
 * faces the viewer; an elbow that is pulled goes round, while the hand stays. Fingers are made on the tab "hands" (HandStage.js). The stage keeps
 * no sign of its own: it is told one (`set_sign`), and says what a hand on it would make of it (`on_hand`, `on_body`).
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
  arm_of,
  circle_of_arm,
  circle_of_numbers,
  circles_of,
  circles_of_bow,
  circles_of_collar,
  is_arm,
  pulled_elbow,
} from "./ArmRig.js";
import { degrees_along, ring_material } from "./Rings.js";
import { prepare_sign, pulled, spots_of } from "./SignPose.js";

const GRAB = 15; // pixels round a joint
const FINE = 0.2; // of the way of the pointer, with Shift
const RING = {
  trunk: 0.15,
  neck: 0.13,
  collar: 0.075,
  shoulder: 0.1,
  elbow: 0.08,
  wrist: 0.07,
}; // metres
const AFTER = 0.25; // seconds that it stands at ease after it was played
const COLOURS = {
  bone: 0x14323a,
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
    view = null, // as it was looked at before: of `view_of` (Workplace.js)
    on_view, // (the same), when it is looked at otherwise
    on_hand, // (side, what is different in the hand, "during" | "done")
    on_body, // ({ head } | { trunk }, "during" | "done")
    on_choose, // ({ joint, side } | null); `side` is null for trunk and neck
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
    chosen = null, // { joint, side }
    circles = [], // of the chosen joint: { axis, mark, range, at }
    near = null,
    held = null,
    handles = true,
    looked = view?.look ?? null,
    turned = view?.at ? view : null, // the view, if it was turned by hand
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
    stick = new THREE.CylinderGeometry(1, 1, 1, 10),
    torus = new THREE.TorusGeometry(1, 0.022, 10, 120),
    bone_colour = plain(COLOURS.bone, 0.7),
    still_colour = plain(COLOURS.bone, 0.25),
    edge_colour = plain(COLOURS.bone),
    point_colour = plain(COLOURS.point),
    chosen_colour = plain(COLOURS.chosen);
  own.push(ball, stick, torus);
  scene.add(over);
  const mark = (joint, side, bone) => {
    const edge = new THREE.Mesh(ball, edge_colour),
      point = new THREE.Mesh(ball, point_colour);
    edge.renderOrder = 11;
    point.renderOrder = 12;
    over.add(edge, point);
    return { joint, side, bone, edge, point, at: null };
  };
  const marks = [
    mark("trunk", null, "spine_02"),
    mark("neck", null, "neck_01"),
    ...["r", "l"].flatMap((side) =>
      [
        ["collar", "clavicle"],
        ["shoulder", "upperarm"],
        ["elbow", "lowerarm"],
        ["wrist", "hand"],
      ].map(([joint, bone]) => mark(joint, side, `${bone}_${side}`)),
    ),
  ];
  const bars = [
    ["pelvis", "spine_01"],
    ["spine_01", "spine_02"],
    ["spine_02", "spine_03"],
    ["spine_03", "neck_01"],
    ["neck_01", "head"],
    ...["r", "l"].flatMap((side) =>
      [
        ["spine_03", `clavicle_${side}`],
        [`clavicle_${side}`, `upperarm_${side}`],
        [`upperarm_${side}`, `lowerarm_${side}`],
        [`lowerarm_${side}`, `hand_${side}`],
        [`hand_${side}`, `middle_01_${side}`],
      ].map(([a, b]) => [a, b, side]),
    ),
  ].map(([a, b, side = null]) => {
    const bar = new THREE.Mesh(stick, bone_colour);
    bar.renderOrder = 10;
    over.add(bar);
    return { a, b, side, bar };
  });
  const rings = COLOURS.rings.map((colour) => {
    const reach = { value: new THREE.Vector2(-Math.PI, Math.PI) },
      mesh = new THREE.Mesh(torus, ring_material(plain(colour, 0.9), reach)),
      knob = new THREE.Mesh(ball, plain(colour));
    mesh.renderOrder = 13;
    knob.renderOrder = 14;
    over.add(mesh, knob);
    return { mesh, knob, reach };
  });

  const at_work = (side) =>
    !!sign?.pose.positions.length &&
    (!side || side === "r" || sign.pose.left !== "none");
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
    lay_circles();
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
  const arm_now = (side) =>
    arm_of(
      character.body,
      made.still(sign.pose.positions[position].at),
      side,
      hand_now(side).wrist,
    );
  /** The circles of the chosen joint, as it stands; while one is turned they stay as they were. */
  function lay_circles() {
    if (held) return;
    circles = [];
    if (!chosen || !made || !at_work(chosen.side)) return;
    const { joint, side } = chosen,
      here = sign.pose.positions[position];
    if (is_arm(joint) && joint !== "collar") {
      const arm = arm_now(side),
        hand = hand_now(side);
      circles = circles_of(joint, arm, hand).map((circle) => ({
        ...circle,
        ...circle_of_arm(character.body, arm, hand, joint, circle.axis),
      }));
      return;
    }
    const numbers =
      joint === "collar"
        ? (hand_now(side).shoulder ?? [0, 0])
        : joint === "neck"
          ? here.head
          : here.trunk;
    circles = (
      joint === "collar"
        ? circles_of_collar(side, numbers)
        : circles_of_bow(numbers)
    ).map((circle, i) => ({
      ...circle,
      ...circle_of_numbers(joint, numbers, i),
    }));
  }
  /** What a number of degrees along a circle makes: told to whom it belongs. */
  function tell(value, when) {
    const { joint, side } = chosen;
    if (!value) return;
    if (joint === "collar") on_hand(side, { shoulder: value }, when);
    else if (is_arm(joint)) on_hand(side, value, when);
    else on_body(joint === "neck" ? { head: value } : { trunk: value }, when);
  }
  const bone_at = (name) =>
    new THREE.Vector3().setFromMatrixPosition(
      character.bones[character.body.joint[name]].matrixWorld,
    );
  /** From the space of the character, before it turned round for the sign, to the room. */
  const to_room = () =>
    character.root
      .getWorldQuaternion(new THREE.Quaternion())
      .multiply(
        new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 0, 1),
          THREE.MathUtils.degToRad(sign?.pose.turned ?? 0),
        ),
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
  const is = (what, other) =>
    !!what && what.joint === other.joint && what.side === other.side;
  function draw_rig() {
    const pixel =
      (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) /
      (canvas.clientHeight || 1);
    for (const { a, b, side, bar } of bars) {
      const from = bone_at(a),
        to = bone_at(b),
        wide = 1.5 * pixel * camera.position.distanceTo(from);
      bar.position.copy(from).add(to).multiplyScalar(0.5);
      bar.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        to.clone().sub(from).normalize(),
      );
      bar.scale.set(wide, from.distanceTo(to), wide);
      bar.material = at_work(side) ? bone_colour : still_colour;
    }
    for (const each of marks) {
      const works = at_work(each.side);
      each.edge.visible = each.point.visible = works;
      each.at = works ? bone_at(each.bone) : null;
      if (!works) continue;
      // the joint of the collarbone is hidden between the shoulders: it is taken halfway along
      if (each.joint === "collar")
        each.at.lerp(bone_at(`upperarm_${each.side}`), 0.45);
      const size =
        pixel *
        camera.position.distanceTo(each.at) *
        (is(near, each) || is(held, each)
          ? 9
          : ["wrist", "elbow"].includes(each.joint)
            ? 7
            : 5.5);
      each.edge.position.copy(each.at);
      each.point.position.copy(each.at);
      each.edge.scale.setScalar(size);
      each.point.scale.setScalar(size * 0.68);
      each.point.material = is(chosen, each) ? chosen_colour : point_colour;
    }
    const middle = chosen && marks.find((each) => is(chosen, each))?.at,
      turn = to_room();
    rings.forEach(({ mesh, knob, reach }, i) => {
      const circle = middle && circles[i];
      mesh.visible = knob.visible = !!circle;
      if (!circle) return;
      const size = RING[chosen.joint],
        axis = vector(circle.axis).applyQuaternion(turn).normalize(),
        // while it is turned the mark goes along, and the circle stays
        toward = vector(circle.mark).applyQuaternion(turn).normalize();
      mesh.userData.axis = axis;
      mesh.position.copy(middle);
      mesh.scale.setScalar(size);
      mesh.quaternion.setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(toward, axis.clone().cross(toward), axis),
      );
      reach.value.set(...circle.range.map((x) => THREE.MathUtils.degToRad(x)));
      if (circle.range[1] - circle.range[0] >= 356)
        reach.value.set(-Math.PI, Math.PI);
      const gone =
        held?.ring === i
          ? Math.min(circle.range[1], Math.max(circle.range[0], held.angle))
          : 0;
      knob.position
        .copy(toward)
        .applyAxisAngle(axis, THREE.MathUtils.degToRad(gone))
        .multiplyScalar(size)
        .add(middle);
      knob.scale.setScalar(
        pixel * camera.position.distanceTo(knob.position) * 5,
      );
      mesh.material.opacity = (held ?? near)?.ring === i ? 1 : held ? 0.3 : 0.8;
    });
  }
  function draw() {
    controls.update();
    if (playing) play_on();
    over.visible = handles && !playing && !!made;
    if (over.visible) draw_rig();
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
    for (const { joint, side, at: place } of marks) {
      if (!place) continue;
      // of two behind each other, the nearer one
      const d =
        off(place) +
        25 *
          (camera.position.distanceTo(place) -
            camera.position.distanceTo(controls.target));
      if (d < far) {
        far = d;
        best = { joint, side };
      }
    }
    if (best && far < GRAB * 0.6) return best;
    let ring = null;
    far = 7;
    rings.forEach(({ mesh, knob }, i) => {
      if (!mesh.visible) return;
      const size = mesh.scale.x,
        middle = camera.position.distanceTo(mesh.position);
      if (off(knob.position) < far + 3) {
        far = off(knob.position) - 3;
        ring = { ring: i };
      }
      for (let k = 0; k < 72; k++) {
        const a = (k / 36) * Math.PI,
          place = mesh.localToWorld(
            new THREE.Vector3(Math.cos(a), Math.sin(a), 0),
          );
        // only its near half is taken hold of
        if (camera.position.distanceTo(place) > middle + 0.1 * size) continue;
        if (off(place) < far) {
          far = off(place);
          ring = { ring: i };
        }
      }
    });
    return ring ?? best;
  }
  const sight_at = (at) => {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(
      new THREE.Vector2(
        (at[0] / canvas.clientWidth) * 2 - 1,
        1 - (at[1] / canvas.clientHeight) * 2,
      ),
      camera,
    );
    return ray.ray;
  };
  function pull(at) {
    const ray = sight_at([at[0] + held.off[0], at[1] + held.off[1]]),
      back = to_room().invert();
    if (held.joint === "elbow") {
      const from = ray.origin
          .clone()
          .sub(
            new THREE.Vector3().setFromMatrixPosition(
              character.root.matrixWorld,
            ),
          )
          .applyQuaternion(back)
          .toArray(),
        along = ray.direction.clone().applyQuaternion(back).toArray();
      return {
        elbow: pulled_elbow(character.body, held.arm, held.hand, {
          from,
          along,
        }),
      };
    }
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        camera.getWorldDirection(new THREE.Vector3()),
        held.place,
      ),
      to = ray.intersectPlane(plane, new THREE.Vector3());
    if (!to) return null;
    const by = to.sub(held.place).applyQuaternion(back).toArray();
    return { arm: pulled(character.body, held.side, held.hand.arm, by) };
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
    if (what.ring !== undefined) held.angle = 0;
    else {
      held.place = marks.find((each) => is(what, each)).at.clone();
      const [x, y] = on_screen(held.place);
      held.off = [x - at[0], y - at[1]];
      held.at = at;
      if (is_arm(what.joint)) {
        held.hand = hand_now(what.side);
        held.arm = arm_now(what.side);
      }
    }
    wake();
  };
  const same = (a, b) =>
    a?.joint === b?.joint && a?.side === b?.side && a?.ring === b?.ring;
  const can_be_pulled = ({ joint }) => joint === "wrist" || joint === "elbow";
  const drag = (event) => {
    const at = on_canvas(event);
    if (!held) {
      const what = event.buttons ? null : find(at);
      if (!same(what, near)) {
        near = what;
        canvas.style.cursor = !what
          ? ""
          : what.ring !== undefined || can_be_pulled(what)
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
    held.moved = true;
    if (held.ring !== undefined) {
      const { mesh } = rings[held.ring];
      held.angle +=
        held.fine *
        degrees_along({
          at,
          was: held.was,
          middle: mesh.position,
          axis: mesh.userData.axis,
          size: mesh.scale.x,
          camera,
          on_screen,
        });
      tell(circles[held.ring].at(held.angle), "during");
    } else if (can_be_pulled(held)) {
      held.at = held.at.map((x, k) => x + step[k] * held.fine);
      const next = pull(held.at);
      if (next) on_hand(held.side, next, "during");
    }
    held.was = at;
  };
  const release = (event) => {
    if (!held || event.pointerId !== held.id) return;
    const { moved, joint, side, ring } = held;
    held = null;
    controls.enabled = true;
    if (moved && ring !== undefined) {
      if (is_arm(chosen.joint)) on_hand(chosen.side, {}, "done");
      else on_body({}, "done");
    } else if (moved && is_arm(joint)) on_hand(side, {}, "done");
    else if (ring === undefined)
      on_choose(is(chosen, { joint, side }) ? null : { joint, side });
    lay_circles();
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
  controls.addEventListener("end", () => {
    turned = {
      look: looked ?? "reader",
      at: camera.position.toArray(),
      to: controls.target.toArray(),
    };
    on_view?.(turned);
  });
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
  /** As it was looked at last. */
  function look_again() {
    if (!turned || !character) return look(looked ?? "reader");
    camera.position.fromArray(turned.at);
    controls.target.fromArray(turned.to);
    controls.update();
    return wake();
  }
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    look_again();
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
      if (was) {
        // another one has another size
        turned = null;
        on_view?.({ look: looked ?? "reader" });
      }
      look_again();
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
    /** { joint, side } or null. */
    choose(what) {
      chosen = what;
      lay_circles();
      wake();
    },
    set_handles(value) {
      handles = value;
      wake();
    },
    look(next) {
      turned = null;
      look(next);
      on_view?.({ look: next });
    },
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
