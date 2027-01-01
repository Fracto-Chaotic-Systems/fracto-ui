import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  create_budget,
  create_sharing,
  first_budget,
  near_of,
} from "./CrowdDetail.js";
import {
  create_character,
  create_kit_materials,
  detail_of,
} from "./KitCharacter.js";
import { LEVEL_ERRORS } from "./KitDetail.js";
import { moment_of } from "./KitMovement.js";
import { create_things } from "./KitThings.js";
import { set_light } from "./PopulationEffects.js";
import { create_docent_spot } from "./DocentSpot.js";
import { create_figure_glow } from "./FigureGlow.js";
import { figure_under } from "./FigurePick.js";
import { pattern_hue } from "./PopulationReview.js";
import { PILE, create_stage_floor } from "./StageFloor.js";
import { create_stage_shadows, rods_of } from "./StageShadows.js";
import { SPACING, team_lines, team_places, team_width } from "./TeamStage.js";
import {
  ARRIVAL_MOVEMENT,
  ARRIVAL_SECONDS,
  REPEAT_SECONDS,
  TOUCH_SECONDS,
  arrival_at,
  quiet_light_at,
} from "../pedestal/Arrival.js";
import { PEDESTAL_HEIGHT, load_pedestals } from "../pedestal/Pedestal.js";

const FEET = 0.09; // metres by which a docent's feet are ahead of its middle
const STAGGER = 0.13; // seconds between one arrival and the next
const STEP_BEFORE = 0.6; // seconds of the step before, when one is chosen
const SCRIPT_REST = 2; // seconds after a script, before it begins again

const TORCHLIGHT = 0.5; // of a torch in the hand, as a lamp's strength

const MEETING = 0.8; // seconds in which the light of a docent goes out when the player arrives
const VIEW = 30; // degrees, from top to bottom
const TELL_MS = 500;
const ROUND = 1.1; // metres about the hips that hold all of a docent, hair and hop
const LEAVES = 1.15; // times that, before somebody in sight counts as out of it
const WORK_MS = 8; // a frame, for the kit's rougher versions; more while docents are assembled
let found = null; // the budget that suited this device, for the next scene

const device = () => ({
  touch: window.matchMedia?.("(pointer: coarse)").matches,
  cores: navigator.hardwareConcurrency,
  memory: navigator.deviceMemory,
});

/** The unsteady light of a flame, about 0.8 to 1. */
const flicker = (t) =>
  0.9 +
  0.06 * Math.sin(t * 9.1) * Math.sin(t * 2.3) +
  0.04 * Math.sin(t * 17.3);

const NO_COLOUR = new THREE.Color(0xffffff);
const PEDESTAL = { at: [0, 0, 0], turn: 0 };
/** Where a movement is to be looked at, from the pedestal: { at, turn }, in the kit's axes. */
export const stage_of = (movement) => movement?.stage ?? PEDESTAL;

/**
 * Shows one individual, or a whole team, assembled live from the kit.
 * `show(people, { family })` replaces who is there; `play(movement)` moves them all.
 * Everyone stands on the pedestal of their torch room. A team drops onto its pedestals row
 * by row (`landing`: the movement "drop"); `arrive()` does it again, for one as well, and
 * playing "drop" does it over and over. `perform(script)` plays a script instead
 * (KitScript.js); `on_step` hears which of its steps the first docent is at.
 * Triangles are shared out by distance within a budget (CrowdDetail.js); `on_detail` hears
 * { triangles, budget, overall }: as drawn, without what is drawn for shadows only; budget null without one;
 * overall: all that is there, in full detail, in sight or not.
 * `room`: a torch room to stand in, everybody on their own pedestal (torchroom/RoomStage.js), instead of
 * lines on a strip of it.
 */
export function create_population_scene(
  host,
  {
    kit,
    file_url,
    label,
    landing,
    resting = null,
    on_status,
    on_pick,
    on_step,
    on_detail,
    room = null,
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
  const camera = new THREE.PerspectiveCamera(VIEW, 1, 0.05, 60),
    controls = new OrbitControls(camera, canvas);
  controls.minDistance = 0.3;
  controls.maxDistance = room ? 45 : 25;
  controls.maxPolarAngle = Math.PI * 0.55;
  // Soft and even: hard shadows in the cheeks make a kind face look grim. The lamps stand
  // low and the ground gives light back, or the chest, which faces up, looks like another
  // skin than the wide face, whose lower half faces down.
  // Their strengths, and where the first one stands, are in PopulationEffects.js.
  const key = new THREE.DirectionalLight(),
    fill = new THREE.DirectionalLight(0xfff6ec),
    rim = new THREE.DirectionalLight(0xeef2ff),
    sky = new THREE.HemisphereLight(0xffffff, 0xf3e8dc),
    shadows = create_stage_shadows(),
    lighting = { key, fill, rim, sky, backdrop: scene.background, shadows };
  set_light(lighting);
  fill.position.set(-1.8, 0.2, 2.4);
  rim.position.set(-2.5, 2.2, -2);
  scene.add(sky, key, fill, rim);
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(14, 64),
    new THREE.MeshStandardMaterial({ color: 0xb9c2c1, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.002;
  ground.visible = !room;
  scene.add(ground);

  // -- what they stand on
  const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    floor = create_stage_floor(),
    pedestals = new Map(), // id → pedestal
    // a few lights of the torches' colour, lent to whoever is arriving
    lamps = Array.from({ length: 3 }, () => new THREE.PointLight(0, 0, 3, 1.6));
  let make = null; // makes pedestals, once the model is there
  const crowd = new THREE.Group(), // the docents and their shadows
    glow = create_figure_glow(renderer, { still: calm }),
    spotlight = room && create_docent_spot();
  if (spotlight) scene.add(spotlight.root);
  scene.add(...lamps, crowd, glow.overlay);
  if (room) {
    room.attach(renderer);
    scene.add(room.root);
  } else scene.add(floor.root);
  const arriving_as = room?.arrival ?? {
    at: arrival_at,
    touch: TOUCH_SECONDS,
    seconds: ARRIVAL_SECONDS,
  };
  (room ? Promise.resolve(room.pedestals) : load_pedestals(renderer)).then(
    (made) => {
      if (disposed) return made.dispose();
      make = made;
      set_stage();
      for (const item of present.values()) {
        stand(item.character.root, item.place);
        lay_shadow(item);
      }
      wake();
    },
    (error) => {
      console.error(error);
      report("pedestal_failed");
    },
  );

  // what a team can show on its faces: the delight of coming home, a blink, and attention
  const team_faces = [
    ...(landing?.values ?? []).map(([name]) => name),
    ...["browInnerUp", "eyeWideLeft", "eyeWideRight"],
  ];
  const present = new Map(); // id → { character, key, place, arriving }
  let movement = null,
    script = null, // plays instead of a movement
    step = null,
    seen = null, // the view last asked for
    unframed = false, // it was asked for before anyone was there to follow
    followed = new THREE.Vector3(), // how far the view has gone along with the docent
    walker = null, // whose eyes one sees with, instead of looking on
    pointed = null, // where the pointer is, in pixels of the picture
    on_sign = false, // it is on an arrow
    chosen = null, // the docent to whom the player is on the way
    meeting = 0, // seconds until its light is out, after the player arrived
    left_at = null, // where one looked from before that
    playing = true,
    clock = 0,
    last = null,
    frame = null,
    disposed = false,
    queue = [],
    wanted = [],
    lines = [], // of the team, front to back
    family = false,
    extra = {},
    rested = 0, // seconds since everyone landed
    failed = false;
  // -- how much detail
  const budget = create_budget(found ?? first_budget(device())),
    rough = detail_of(kit),
    share_out = create_sharing(LEVEL_ERRORS),
    view = new THREE.Frustum(),
    sphere = new THREE.Sphere(),
    seen_through = new THREE.Matrix4();
  let choice = "auto", // or a number of triangles, or "full"
    limited = false,
    scenery = 0, // triangles that are not docents
    for_shadows = 0, // drawn into the shadow maps, of a few lamps by turns
    told = -Infinity,
    later = null, // when there is more to tell
    said = "";
  const allowed = () =>
    choice === "auto" ? budget.value : choice === "full" ? Infinity : choice;
  // The renderer counts them with the picture, but their number is another in every frame.
  const draw_shadows = renderer.shadowMap.render;
  renderer.shadowMap.render = (...all) => {
    const { render } = renderer.info,
      before = render.triangles;
    draw_shadows.apply(renderer.shadowMap, all);
    for_shadows = render.triangles - before;
  };
  /** Triangles of all that is there, in full detail. */
  function count_all() {
    let sum = 0;
    const count = (part) => {
      if (part === crowd) return;
      const { geometry } = part;
      if (part.isMesh && geometry)
        sum +=
          ((geometry.index ?? geometry.attributes.position)?.count ?? 0) *
          ((part.isInstancedMesh ? part.count : geometry.instanceCount) ?? 1);
      part.children.forEach(count);
    };
    count(scene);
    sum /= 3;
    for (const { character } of present.values())
      sum += character.costs?.[0] ?? character.full_cost;
    // on their own these are drawn at the level of whoever stands there
    for (const [id] of room ? [] : pedestals)
      sum +=
        (make?.costs[0] ?? 0) -
        (make?.costs[present.get(id)?.character.level ?? 0] ?? 0);
    return Math.round(sum);
  }
  /** What is far away is told apart as finely as what is near. */
  function set_near() {
    let distance = Infinity;
    for (const { place } of wanted)
      distance = Math.min(
        distance,
        Math.hypot(
          camera.position.x - place.x,
          camera.position.y - place.y - 0.7,
          camera.position.z - place.z,
        ) - ROUND,
      );
    const near = near_of(Number.isFinite(distance) ? distance : 0);
    if (near === camera.near) return;
    camera.near = near;
    camera.updateProjectionMatrix();
  }
  /** Decides, for every frame, who is in sight and who gets how much detail. */
  function share() {
    camera.updateMatrixWorld();
    view.setFromProjectionMatrix(
      seen_through.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    );
    const people = [];
    for (const [id, item] of present) {
      const { character } = item;
      if (item.drawn) character.middle(sphere.center);
      else {
        sphere.center.copy(character.root.position);
        sphere.center.y += character.height * 0.5;
      }
      sphere.radius = ROUND * (item.sees ? LEAVES : 1);
      const sees = view.intersectsSphere(sphere);
      character.out_of_sight(!sees);
      item.sees = sees;
      if (sees)
        people.push({
          id,
          character,
          // of the face, which is what one looks at, rather than the middle
          distance: Math.max(
            0.1,
            camera.position.distanceTo(sphere.center) - 0.25,
          ),
          height: character.height,
          level: character.level,
        });
    }
    if (!rough.ready) {
      limited = false;
      return;
    }
    const scale =
      renderer.domElement.height /
      2 /
      Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const result = share_out(
      people.map((one) => ({
        ...one,
        costs: one.character.costs.map(
          (cost, i) => cost + (make?.costs[i] ?? 0),
        ),
      })),
      choice === "full" ? Infinity : allowed() - scenery,
      choice === "full" ? Infinity : scale,
    );
    limited = result.limited;
    for (const { id, character } of people) {
      character.detail(result.levels.get(id));
      pedestals.get(id)?.detail(character.level);
    }
  }
  /** After a frame: what it cost, and whether the device keeps up. */
  function measure(now) {
    const triangles = renderer.info.render.triangles - for_shadows;
    let docents = 0;
    for (const item of present.values()) {
      const { character } = item;
      item.drawn = true;
      if (!item.sees) continue;
      docents += make?.costs[character.level] ?? 0;
      if (character.root.visible)
        docents += character.costs?.[character.level] ?? character.full_cost;
    }
    scenery = Math.max(0, triangles - docents);
    if (choice !== "auto" || queue.length || !rough.ready || last === null)
      budget.reset();
    else if (budget.frame(now, triangles, limited)) {
      found = budget.value;
    }
    const most = allowed(),
      line = `${triangles} ${most}`;
    if (line === said) return;
    if (now - told < TELL_MS) {
      later ??= setTimeout(() => {
        later = null;
        wake();
      }, TELL_MS);
      return;
    }
    told = now;
    said = line;
    on_detail?.({
      triangles,
      budget: Number.isFinite(most) ? most : null,
      overall: count_all(),
    });
  }
  const report = (name) => !disposed && on_status?.(name);
  const dropping = () =>
    !script && landing && movement?.name === ARRIVAL_MOVEMENT;
  const wake = () => {
    if (!disposed && frame === null) frame = requestAnimationFrame(tick);
  };
  const materials = create_kit_materials(kit, file_url, (problem) => {
    if (problem) report("texture_failed");
    wake();
  });

  const things = create_things(renderer, {
    on_ready: () => wake(),
    on_problem: () => report("thing_failed"),
  });

  const remove = (id) => {
    present.get(id)?.shadow.dispose();
    present.get(id)?.character.dispose();
    present.delete(id);
  };
  /** Pedestals for everyone who is to come, and the steps they stand on. */
  const set_stage = () => {
    const ids = new Set(wanted.map(({ person }) => person.id));
    for (const [id, pedestal] of pedestals)
      if (!ids.has(id)) {
        pedestal.dispose();
        pedestals.delete(id);
      }
    if (!room)
      floor.lay(
        lines,
        family ? team_width(lines) : 1.3,
        wanted.length ? pattern_hue(kit, wanted[0].person.world) : 0,
      );
    if (!make) return;
    for (const { person, place } of wanted) {
      if (!pedestals.has(person.id)) {
        const pedestal = make.create({
          code: person.id,
          hue: pattern_hue(kit, person.world),
        });
        pedestals.set(person.id, pedestal);
        scene.add(pedestal.root);
      }
      pedestals.get(person.id).root.position.set(place.x, place.y, place.z);
    }
  };
  /** Where a docent stands: with its feet in the middle of the deck. */
  const stand = (root, place) => {
    const { at, turn } = stage_of(movement),
      faces = place.turn ?? 0,
      way = THREE.MathUtils.degToRad(turn) + faces,
      [c, s] = [Math.cos(faces), Math.sin(faces)];
    root.rotation.z = way;
    root.position.set(
      place.x + at[0] * c - at[1] * s - FEET * Math.sin(way),
      place.y + (make ? PEDESTAL_HEIGHT + at[2] : 0),
      place.z - at[0] * s - at[1] * c - FEET * Math.cos(way),
    );
  };
  const take_places = () => {
    for (const { character, place } of present.values())
      stand(character.root, place);
  };
  /** Where its shadow falls: on the pedestal, and on the carpet, as far as its tier goes. */
  const lay_shadow = ({ shadow, place }) =>
    shadow.stand(place, {
      level: place.y + PILE + 0.001,
      deck: make ? place.y + PEDESTAL_HEIGHT : null,
      edge: lines[place.row]?.edge ?? null,
    });

  const build = ({ person, place, key: version }) => {
    const character = create_character(kit, materials, person, {
      faces: family ? team_faces : true,
      things,
    });
    const known = present.has(person.id); // only changed: already standing there
    remove(person.id);
    stand(character.root, place);
    character.root.userData.id = person.id;
    crowd.add(character.root);
    // waiting for its row; nobody drops onto a pedestal to be seen beside it
    const arriving =
      family && !known && !script && !movement?.stage ? -Infinity : null;
    character.root.visible = arriving === null;
    const rods = rods_of(kit.joint, character.body, character.height),
      shadow = shadows.create(rods),
      item = { character, shadow, rods, key: version, place, arriving };
    crowd.add(shadow.root);
    lay_shadow(item);
    present.set(person.id, item);
    // in a family nobody moves in step
    character.offset = family ? ((person.individual ?? 0) * 0.37) % 3 : 0;
  };

  const waiting = () =>
    [...present.values()].filter(({ arriving }) => arriving === -Infinity);
  /** Sends the waiting ones down, one just after the other. */
  const release = (list = waiting()) =>
    list.forEach((item, i) => {
      item.arriving = -i * STAGGER;
    });
  const falling = () =>
    [...present.values()].some(
      ({ arriving }) =>
        Number.isFinite(arriving ?? NaN) && arriving < arriving_as.touch + 0.2,
    );

  /** One moment of an arrival. Whoever chose to play the drop sees it, others may ask for calm. */
  const quiet = () => calm && !dropping() && !script;
  function arrive(item, delta) {
    const { character } = item;
    item.arriving += delta;
    const at = quiet()
      ? { drop: Infinity, light: quiet_light_at(item.arriving) }
      : arriving_as.at(item.arriving);
    character.root.visible = at.drop !== null;
    pedestals.get(character.id)?.light(at.light);
    if (room) {
      stand(character.root, item.place);
      character.root.position.y += at.above ?? 0;
    }
    if (item.arriving >= arriving_as.seconds) {
      item.arriving = null;
      pedestals.get(character.id)?.light(0);
    }
    return at;
  }
  /** Seconds since the light of its drop came on. */
  const lit_for = (item) => (script ? item.since : item.arriving) ?? -Infinity;
  const shine = () => {
    const lit = [...present.values()]
      .filter(
        (item) => lit_for(item) > 0 && lit_for(item) < arriving_as.seconds,
      )
      .sort(
        (a, b) =>
          Math.abs(lit_for(a) - arriving_as.touch) -
          Math.abs(lit_for(b) - arriving_as.touch),
      );
    // the lamps that are left go to the torches in their hands, the nearest first
    const flames = [...present.values()]
      .flatMap(({ character }) =>
        character.root.visible ? character.hands.flames() : [],
      )
      .sort(
        (a, b) =>
          a.place.distanceTo(camera.position) -
          b.place.distanceTo(camera.position),
      );
    // the player's own drop comes before everybody else's
    const own = walker?.now().light ?? 0;
    if (own > 0) lit.unshift(null);
    lamps.forEach((lamp, i) => {
      if (own > 0 && i === 0) {
        lamp.intensity = 1.1 * own;
        lamp.color.copy(walker.colour);
        lamp.position.set(0, 0.6, 0);
        return;
      }
      const item = lit[i],
        pedestal = item && pedestals.get(item.character.id);
      lamp.intensity = pedestal
        ? 1.1 *
          (quiet()
            ? quiet_light_at(lit_for(item))
            : arriving_as.at(lit_for(item)).light)
        : 0;
      if (!pedestal) {
        const flame = flames.shift();
        if (!flame) return;
        lamp.intensity = TORCHLIGHT * flame.strength * flicker(clock + i * 7);
        lamp.color.copy(flame.colour);
        lamp.position.copy(flame.place);
        return;
      }
      lamp.color.copy(pedestal.colour);
      lamp.position.set(
        item.place.x + 0.3 * Math.sin(item.place.turn ?? 0),
        item.place.y + PEDESTAL_HEIGHT + 0.25,
        item.place.z + 0.3 * Math.cos(item.place.turn ?? 0),
      );
    });
  };

  /** Everyone at their moment of the script, one just after the other. */
  function perform() {
    const long = script.seconds + SCRIPT_REST;
    [...present.values()].forEach((item, i) => {
      const { character } = item,
        behind = clock - i * STAGGER,
        now = character.perform(
          script,
          behind < 0 ? 0 : behind % long,
          extra,
          clock + character.offset,
        );
      item.since = now.since;
      character.root.visible = !!now.pose;
      pedestals.get(character.id)?.light(now.light);
      if (i) return;
      if (now.index !== step) on_step?.((step = now.index));
      if (seen !== "head" || family) return;
      // close up, the view goes along, except with the fall
      const falls = script.parts[now.index].name === ARRIVAL_MOVEMENT,
        [x, y, z] = falls ? [0, 0, 0] : now.moved;
      ahead.set(x, z, -y);
      controls.target.add(ahead).sub(followed);
      camera.position.add(ahead).sub(followed);
      followed.copy(ahead);
    });
  }
  const ahead = new THREE.Vector3();
  /** Ends arrivals under way; those who wait for their row go on waiting, or not. */
  const settle = (waiting_too = false) => {
    for (const item of present.values()) {
      if (item.arriving === -Infinity && !waiting_too) continue;
      item.arriving = item.since = null;
      item.character.root.visible = true;
      pedestals.get(item.character.id)?.light(0);
    }
  };

  const again = () => {
    for (const item of present.values()) item.character.root.visible = false;
    release([...present.values()]);
  };

  function tick(now) {
    frame = null;
    if (disposed) return;
    // building takes a moment, which would show in a fall: one after the other
    if (queue.length && !falling()) {
      try {
        build(queue.shift());
      } catch (error) {
        console.error(error);
        failed = true;
        queue = [];
      }
      report(failed ? "failed" : queue.length ? "assembling" : "ready");
      if (unframed && present.size) look(seen);
      if (family) {
        // a line comes down together, once all of it is there
        const next = queue[0]?.place.row;
        const ready = waiting().filter(({ place }) => place.row !== next);
        if (ready.length) release(ready);
      }
    }
    const delta = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
    last = now;
    if (playing && !(script && queue.length)) clock += delta;
    // "drop" is played by dropping, again and again, not by running its frames in a circle
    if (dropping() && playing && !queue.length && present.size) {
      const landed = [...present.values()].every(
        (item) => item.arriving === null,
      );
      rested = landed ? rested + delta : 0;
      if (rested >= REPEAT_SECONDS) {
        rested = 0;
        again();
      }
    }
    let arrivals = false;
    if (!rough.ready)
      rough.work(Math.max(queue.length ? WORK_MS * 5 : WORK_MS, delta * 400));
    if (walker) see_through(walker, delta);
    set_near();
    share();
    if (script) perform();
    for (const item of script ? [] : present.values()) {
      const { character } = item,
        alive = clock + character.offset;
      if (item.arriving !== null && item.arriving !== -Infinity) {
        arrivals = true;
        const { drop } = arrive(item, dropping() && !playing ? 0 : delta);
        if (drop === null) continue;
        if (landing && drop < (landing.frames - 1) / landing.fps) {
          character.play(landing, drop, extra, alive);
          continue;
        }
      }
      if (dropping())
        character.play(landing, Infinity, extra, alive); // stands as it landed
      else
        character.play(
          movement ?? resting, // without a movement: standing still, as idle begins
          movement ? moment_of(movement, alive) : 0,
          extra,
          alive,
        );
    }
    if (dropping() && !playing) arrivals = false; // held where it is
    shine();
    for (const { character } of present.values())
      character.hands.update(
        playing ? delta : 0,
        camera,
        renderer.domElement.height,
      );
    for (const { character, shadow, sees } of present.values()) {
      shadow.root.visible = sees && character.root.visible;
      if (!shadow.root.visible) continue;
      character.root.updateMatrixWorld();
      shadow.follow(character.bones);
    }
    if (room)
      for (const [id, { character, arriving }] of present)
        pedestals.get(id)?.stand?.(
          crowd.visible &&
            character.root.visible &&
            !movement?.stage && // there it is beside the pedestal
            (arriving === null || arriving >= arriving_as.touch),
        );
    if (!walker) controls.update();
    light_up(delta);
    room?.update(playing ? delta : 0, camera, renderer.domElement.height);
    renderer.render(scene, camera);
    measure(now);
    if (
      queue.length ||
      !rough.ready ||
      arrivals ||
      (walker && !document.hidden) ||
      ((movement || script) && playing && !document.hidden)
    )
      wake();
    else last = null;
  }

  /** The next moment of whoever walks here, seen with their eyes. */
  function see_through(one, delta) {
    one.step(delta);
    const { at, yaw, pitch } = one.now();
    camera.position.set(...at);
    camera.rotation.set(pitch, yaw, 0, "YXZ");
    on_sign = !!one.signs?.update(
      delta,
      camera,
      host.clientWidth,
      host.clientHeight,
    );
  }
  const spot = new THREE.Vector3();
  /** Who is at a place of the picture, in pixels; nobody while the player speaks with one of them. */
  function docent_at(point) {
    if (!crowd.visible || walker.met?.()) return null;
    const { clientWidth: w, clientHeight: h } = host,
      focal = h / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)),
      figures = [];
    for (const [id, { character, rods, sees, arriving }] of present) {
      if (!sees || arriving !== null || !character.root.visible) continue;
      figures.push({
        id,
        far: camera.position.distanceTo(character.middle(spot)),
        thick: rods.thick,
        ends: rods.points.map((at, i) => {
          spot
            .copy(at)
            .applyMatrix4(character.bones[rods.joints[i]].matrixWorld)
            .applyMatrix4(camera.matrixWorldInverse);
          const deep = -spot.z;
          return {
            x: w / 2 + (spot.x * focal) / deep,
            y: h / 2 - (spot.y * focal) / deep,
            deep,
          };
        }),
      });
    }
    return figure_under(point, figures, focal);
  }
  const figure_of = (id) =>
    present.has(id) && {
      id,
      root: present.get(id).character.root,
      colour: pedestals.get(id)?.colour ?? NO_COLOUR,
    };
  /** Whoever can be chosen with the pointer is outlined; on the way to a docent that one alone, until the player is there. */
  function light_up(delta) {
    const going = walker?.going?.() ?? null;
    if (chosen && !going && walker?.met?.() === chosen) meeting = MEETING;
    else meeting = going ? 0 : Math.max(0, meeting - delta);
    chosen = going;
    // as soon as the outline is out, the light comes on
    const met = (!meeting && walker?.met?.()) || null;
    spotlight?.update(
      delta,
      met && present.has(met)
        ? {
            id: met,
            place: present.get(met).place,
            height: present.get(met).character.height,
          }
        : null,
    );
    const free = walker?.visit && !going && !meeting,
      under =
        free && pointed && !on_sign && !dragging ? docent_at(pointed) : null,
      id = going ?? under;
    if (walker) canvas.style.cursor = on_sign || under ? "pointer" : "";
    glow.update(delta, camera, {
      figure: (id && figure_of(id)) || null,
      find: figure_of,
      fade: meeting ? MEETING : undefined,
      width: host.clientWidth,
      height: host.clientHeight,
    });
  }

  function look(view) {
    seen = view;
    if (walker) return;
    followed.set(0, 0, 0);
    unframed = !!script && !present.size;
    const one = wanted[0]?.person,
      tall = one?.genes[kit.height.gene] ?? 1.3;
    if (room) room.look(camera, controls);
    else if (family) {
      const { y, z } = lines.at(-1),
        wide = team_width(lines),
        tall = 1.75 + y,
        slope = 0.24 + 0.05 * Math.min(3, lines.length - 1); // to see over the front line
      const flat = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)),
        far = Math.max(
          // the first line and its carpet, and the last, from side to side
          (wide * 0.5) / (flat * camera.aspect) + 0.6,
          (tall * 0.5 + slope * (1.2 - z) * 0.6) / flat,
        );
      const middle = tall * 0.45 - 0.05;
      controls.target.set(0, middle, z * 0.35);
      camera.position.set(0, middle + far * slope, z * 0.1 + far);
    } else if (movement?.stage && !script) {
      // away from the pedestal, and half from the side
      const { at } = movement.stage,
        [x, z, y] = [at[0], -at[1], PEDESTAL_HEIGHT + at[2]],
        head = view === "head";
      controls.target.set(x, y + tall * (head ? 0.86 : 0.5), z);
      camera.position.set(
        x + (head ? 1 : 1.9),
        y + tall * (head ? 0.9 : 0.72),
        z + (head ? 1 : 2.8),
      );
    } else if (view === "head") {
      controls.target.set(0, tall * 0.86 + PEDESTAL_HEIGHT, 0);
      camera.position.set(0.45, tall * 0.9 + PEDESTAL_HEIGHT, 1.35);
    } else {
      // of a script, all of its way, more from the side
      const [least, most] = (script &&
          [...present.values()][0]?.character.reach(script)) || [0, 0],
        way = most - least,
        middle = (most + least) / 2;
      controls.target.set(0, tall * 0.53 + PEDESTAL_HEIGHT / 2, middle);
      camera.position.set(
        0.9 + 1.5 * way,
        tall * 0.7 + PEDESTAL_HEIGHT,
        middle + 3.3 + 0.2 * way,
      );
    }
    controls.update();
    wake();
  }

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
  controls.addEventListener("change", wake);
  document.addEventListener("visibilitychange", wake);
  let down = null,
    dragging = false;
  const press = (event) => {
    down = [event.clientX, event.clientY];
  };
  /** Where the pointer is, in pixels of the picture. */
  const place_in = (event) => {
    const box = canvas.getBoundingClientRect();
    return {
      x: event.clientX - box.left,
      y: event.clientY - box.top,
      touch: event.pointerType === "touch",
    };
  };
  const point = (event) => {
    pointed =
      event.type === "pointerleave" || event.pointerType === "touch"
        ? null
        : place_in(event);
    // while the picture is dragged nothing in it is chosen
    dragging =
      !!event.buttons &&
      (dragging ||
        (!!down &&
          Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 5));
    walker?.signs?.point(dragging ? null : pointed);
  };
  const pick = (event) => {
    dragging = false;
    if (!down || event.button) return;
    const still = walker && event.pointerType === "touch" ? 12 : 5; // fingers roll
    if (Math.hypot(event.clientX - down[0], event.clientY - down[1]) > still)
      return;
    if (walker?.signs?.tap(place_in(event)) || !family) return;
    if (walker?.visit) {
      const id = docent_at(place_in(event));
      if (!id || !walker.visit(id)) return;
      on_pick?.(id);
      return;
    }
    // nearest figure on screen: cheaper than asking which triangle was hit
    const box = canvas.getBoundingClientRect(),
      x = ((event.clientX - box.left) / box.width) * 2 - 1,
      y = 1 - ((event.clientY - box.top) / box.height) * 2;
    let best = null,
      near = 0.2;
    for (const [id, { character }] of present) {
      const at = character.root.position.clone();
      at.y += character.height * 0.6;
      at.project(camera);
      const d = Math.hypot((at.x - x) * camera.aspect, (at.y - y) * 0.6);
      if (d < near) {
        near = d;
        best = id;
      }
    }
    if (best) on_pick?.(best);
  };
  canvas.addEventListener("pointerdown", press);
  canvas.addEventListener("pointerup", pick);
  canvas.addEventListener("pointermove", point);
  canvas.addEventListener("pointerleave", point);
  const lost = (event) => {
    event.preventDefault();
    report("failed");
  };
  canvas.addEventListener("webglcontextlost", lost);
  resize();

  return {
    /** `people`: individuals with their genes. Only those that changed are rebuilt. */
    show(people, { family: many = false } = {}) {
      const other = many !== family;
      family = many;
      failed = false;
      if (other) [...present.keys()].forEach(remove);
      lines = room ? [] : team_lines(people);
      const places = room
        ? people
            .map((person) => ({ person, ...room.place_of(person.id) }))
            .sort((a, b) => a.row - b.row)
        : many
          ? team_places(lines)
          : [{ x: 0, y: 0, z: 0, row: 0 }];
      wanted = (many ? places.map(({ person }) => person) : people).map(
        (person, i) => ({
          person,
          place: places[i],
          key: JSON.stringify(person.genes),
        }),
      );
      const ids = new Set(people.map((person) => person.id));
      for (const id of [...present.keys()])
        if (!ids.has(id) && (many || !people.length)) remove(id);
      queue = wanted.filter(({ person, key: version }) => {
        const is = present.get(person.id);
        return !is || is.key !== version;
      });
      if (!many && queue.length === 0)
        for (const id of [...present.keys()]) if (!ids.has(id)) remove(id);
      if (!many && queue.length) {
        // keep showing the last one until the next stands ready
        const next = queue[0],
          [stale] = [...present.keys()].filter((id) => id !== next.person.id);
        if (stale) remove(stale);
      }
      if (script && queue.some(({ person }) => !present.has(person.id)))
        clock = 0; // someone new: from the beginning
      set_stage();
      report(queue.length ? "assembling" : "ready");
      wake();
    },
    /** Whoever is there drops onto the pedestals once more. */
    arrive() {
      if (queue.length) return;
      if (script || movement?.stage) clock = 0;
      else again();
      last = null;
      wake();
    },
    play(next) {
      const was = dropping() || script,
        scripted = !!script;
      script = step = null;
      const before = stage_of(movement);
      movement = next;
      const moves = stage_of(movement) !== before;
      if (moves) {
        settle(true);
        take_places();
      }
      clock = 0;
      rested = REPEAT_SECONDS; // a drop that is chosen starts at once
      if (was && !dropping()) settle();
      if (scripted || (moves && !family)) look(seen);
      wake();
    },
    /** Plays a script (`prepare_script`) over and over, from its beginning. */
    perform(next) {
      settle(true);
      script = next;
      movement = step = null;
      take_places();
      clock = 0;
      look(seen);
      wake();
    },
    /** To one step of the script, a moment early, to see how it is reached. */
    go_to_step(index) {
      if (!script) return;
      clock = Math.max(0, script.parts[index].start - STEP_BEFORE);
      wake();
    },
    set_playing(value) {
      playing = value;
      wake();
    },
    set_values(values) {
      extra = values;
      wake();
    },
    /** `changed`: effects that are not as usual (PopulationEffects.js). */
    set_effects(changed) {
      set_light(lighting, changed);
      wake();
    },
    /** `value`: triangles for the whole picture, "auto" as the device allows, or "full". */
    set_budget(value) {
      choice = value;
      told = -Infinity;
      wake();
    },
    look,
    /**
     * Sees with the eyes of somebody who walks here: { step(seconds), now(), colour, view }, as of
     * `create_room_walk` (torchroom/RoomWalk.js), `view` in degrees; null: looks on from outside again.
     * `signs`: what of the room answers to clicks and touches first, as the arrows of torchroom/RoomArrows.js:
     * { root, update(delta, camera, width, height), point(at), tap(at) }. `visit(id)`: a docent is clicked, which may be
     * outlined for that when pointed at; `met()`: the one with whom the player speaks, who stands in a
     * spotlight, and then nobody can be chosen; `going()`: to whom the player
     * is on the way: that one stays outlined, and nobody else.
     */
    walk(one) {
      if (one && !walker)
        left_at = [camera.position.clone(), controls.target.clone()];
      if (!one && walker) {
        camera.position.copy(left_at[0]);
        controls.target.copy(left_at[1]);
      }
      walker?.signs?.root.removeFromParent();
      walker = one;
      if (one?.signs) scene.add(one.signs.root);
      canvas.style.cursor = "";
      pointed = chosen = null;
      meeting = 0;
      if (!one) spotlight?.off();
      on_sign = false;
      controls.enabled = !one;
      camera.fov = one?.view ?? VIEW;
      camera.updateProjectionMatrix();
      last = null;
      wake();
    },
    canvas,
    /** Only the stage, without anybody on it, or not. */
    set_crowd(visible) {
      crowd.visible = visible;
      wake();
    },
    /** What of the room is shown (`ROOM_PARTS`). */
    set_parts(parts) {
      room?.set_parts(parts);
      wake();
    },
    /** Looks from one point at another, in metres. */
    eye(from, to) {
      camera.position.set(...from);
      controls.target.set(...to);
      controls.update();
      wake();
    },
    /** For tests and pictures: exactly this moment, drawn now. */
    freeze(seconds) {
      playing = false;
      clock = seconds;
      while (queue.length) build(queue.shift());
      for (const item of present.values()) {
        item.arriving = null;
        item.character.root.visible = true;
        stand(item.character.root, item.place);
        pedestals.get(item.character.id)?.light(0);
      }
      rough.work();
      for (let i = 0; i < 2; i++) {
        // twice: what the first one cost is known to the second
        if (frame !== null) cancelAnimationFrame(frame);
        told = -Infinity;
        for (const { character } of present.values()) character.refresh();
        tick(performance.now());
      }
    },
    present,
    dispose() {
      disposed = true;
      clearTimeout(later);
      if (frame !== null) cancelAnimationFrame(frame);
      watcher.disconnect();
      document.removeEventListener("visibilitychange", wake);
      canvas.removeEventListener("webglcontextlost", lost);
      controls.dispose();
      [...present.keys()].forEach(remove);
      materials.dispose();
      things.dispose();
      wanted = lines = [];
      set_stage();
      make?.dispose();
      floor.dispose();
      room?.dispose();
      shadows.dispose();
      glow.dispose();
      spotlight?.dispose();
      ground.geometry.dispose();
      ground.material.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
