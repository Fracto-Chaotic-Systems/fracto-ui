import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { create_character, create_kit_materials } from "./KitCharacter.js";
import { pattern_hue } from "./PopulationReview.js";
import {
  ARRIVAL_MOVEMENT,
  ARRIVAL_SECONDS,
  REPEAT_SECONDS,
  TOUCH_SECONDS,
  arrival_at,
  quiet_light_at,
} from "../pedestal/Arrival.js";
import {
  PEDESTAL_HEIGHT,
  PEDESTAL_LETTERS,
  load_pedestals,
} from "../pedestal/Pedestal.js";

const SPACING = 0.85; // metres between neighbours in a family line-up
const TIER = { rise: 0.45, deep: 0.9 }; // the steps on which the rows stand
const FEET = 0.09; // metres by which a docent's feet are ahead of its middle
const STAGGER = 0.13; // seconds between one arrival and the next
const READABLE = 8; // pixels: smaller letters on the pedestals get a sign

/** How a team stands: one to four rows, about equally long. */
export function family_rows(count) {
  const rows = count > 24 ? 4 : count > 14 ? 3 : count > 6 ? 2 : 1;
  return { rows, per_row: Math.ceil(count / rows) };
}

/** Where its members stand; each row is higher than the one before it. */
export function family_places(count) {
  const { rows, per_row } = family_rows(count);
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / per_row),
      wide = row === rows - 1 ? count - row * per_row : per_row,
      shift = row % 2 && wide === per_row ? 0.5 : 0; // to look between the shoulders
    return {
      x: ((i % per_row) - (wide - 1) / 2 + shift) * SPACING,
      y: row * TIER.rise,
      z: -row * TIER.deep,
    };
  });
}

/**
 * Shows one individual, or a whole team, assembled live from the kit.
 * `show(people, { family })` replaces who is there; `play(movement)` moves them all.
 * Everyone stands on the pedestal of their torch room. A team drops onto its pedestals row
 * by row (`landing`: the movement "drop"); `arrive()` does it again, for one as well, and
 * playing "drop" does it over and over.
 */
export function create_population_scene(
  host,
  { kit, file_url, label, landing, on_status, on_pick },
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
  scene.background = new THREE.Color(0xcfd6d8);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60),
    controls = new OrbitControls(camera, canvas);
  controls.minDistance = 0.3;
  controls.maxDistance = 25;
  controls.maxPolarAngle = Math.PI * 0.55;
  // soft and even: hard shadows in the cheeks make a kind face look grim
  const key = new THREE.DirectionalLight(0xfff1dd, 1.9),
    fill = new THREE.DirectionalLight(0xfff6ec, 0.9),
    rim = new THREE.DirectionalLight(0xeef2ff, 0.9);
  key.position.set(1.4, 2.2, 3);
  fill.position.set(-1.8, 0.9, 3);
  rim.position.set(-2.5, 2.2, -2);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xc4b8a8, 2.1), key, fill, rim);
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(14, 64),
    new THREE.MeshStandardMaterial({ color: 0xb9c2c1, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.002;
  scene.add(ground);

  // -- what they stand on
  const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    steps = new THREE.Group(),
    stone = new THREE.MeshStandardMaterial({ color: 0xaeb7b6, roughness: 1 }),
    pedestals = new Map(), // id → pedestal
    // a few lights of the torches' colour, lent to whoever is arriving
    lamps = Array.from({ length: 3 }, () => new THREE.PointLight(0, 0, 3, 1.6));
  let make = null; // makes pedestals, once the model is there
  scene.add(steps, ...lamps);
  load_pedestals(renderer).then(
    (made) => {
      if (disposed) return made.dispose();
      make = made;
      set_stage();
      for (const { character, place } of present.values())
        stand(character.root, place);
      wake();
    },
    (error) => {
      console.error(error);
      report("pedestal_failed");
    },
  );

  const present = new Map(); // id → { character, key, place, arriving }
  let movement = null,
    playing = true,
    clock = 0,
    last = null,
    frame = null,
    disposed = false,
    queue = [],
    wanted = [],
    family = false,
    extra = {},
    rested = 0, // seconds since everyone landed
    failed = false;
  const report = (name) => !disposed && on_status?.(name);
  const dropping = () => landing && movement?.name === ARRIVAL_MOVEMENT;
  const wake = () => {
    if (!disposed && frame === null) frame = requestAnimationFrame(tick);
  };
  const materials = create_kit_materials(kit, file_url, (problem) => {
    if (problem) report("texture_failed");
    wake();
  });

  // -- who is who in a group: a small sign on each one's tunic
  const signs = document.createElement("div");
  signs.setAttribute("aria-hidden", "true"); // the tree names them already
  signs.className = "signs";
  host.append(signs);
  const spot = new THREE.Vector3();
  const place_signs = () => {
    const { clientWidth: w, clientHeight: h } = host;
    // the pedestals name everyone; signs help only where that is too small to read
    const far = camera.position.distanceTo(controls.target),
      metre =
        h / (2 * far * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    signs.hidden = make && PEDESTAL_LETTERS * metre >= READABLE;
    if (signs.hidden) return;
    for (const { place, sign } of present.values()) {
      if (!sign) continue;
      spot.set(place.x, place.y - 0.075, place.z + 0.27); // just below the brass
      spot.project(camera);
      sign.style.transform = `translate(-50%, -50%) translate(${((spot.x + 1) / 2) * w}px, ${((1 - spot.y) / 2) * h}px)`;
    }
  };

  const remove = (id) => {
    present.get(id)?.character.dispose();
    present.get(id)?.sign?.remove();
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
    for (const step of [...steps.children]) {
      step.geometry.dispose();
      step.removeFromParent();
    }
    const { rows, per_row } = family_rows(wanted.length);
    for (let row = 1; row < rows; row++) {
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(
          (per_row + 1.2) * SPACING,
          row * TIER.rise,
          TIER.deep,
        ),
        stone,
      );
      step.position.set(0, (row * TIER.rise) / 2 - 0.002, -row * TIER.deep);
      steps.add(step);
    }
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
  const stand = (root, place) =>
    root.position.set(
      place.x,
      place.y + (make ? PEDESTAL_HEIGHT : 0),
      place.z - FEET,
    );

  const build = ({ person, place, key: version }) => {
    const character = create_character(kit, materials, person, {
      faces: !family,
    });
    const known = present.has(person.id); // only changed: already standing there
    remove(person.id);
    stand(character.root, place);
    character.root.userData.id = person.id;
    scene.add(character.root);
    let sign = null;
    if (family) {
      sign = document.createElement("span");
      sign.textContent = person.id;
      signs.append(sign);
    }
    const arriving = family && !known ? -Infinity : null; // waiting for its row
    character.root.visible = arriving === null;
    present.set(person.id, { character, key: version, place, sign, arriving });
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
        Number.isFinite(arriving ?? NaN) && arriving < TOUCH_SECONDS + 0.2,
    );

  /** One moment of an arrival. Whoever chose to play the drop sees it, others may ask for calm. */
  const quiet = () => calm && !dropping();
  function arrive(item, delta) {
    const { character } = item;
    item.arriving += delta;
    const at = quiet()
      ? { drop: Infinity, light: quiet_light_at(item.arriving) }
      : arrival_at(item.arriving);
    character.root.visible = at.drop !== null;
    pedestals.get(character.id)?.light(at.light);
    if (item.arriving >= ARRIVAL_SECONDS) {
      item.arriving = null;
      pedestals.get(character.id)?.light(0);
    }
    return at;
  }
  const shine = () => {
    const lit = [...present.values()]
      .filter(({ arriving }) => arriving > 0)
      .sort(
        (a, b) =>
          Math.abs(a.arriving - TOUCH_SECONDS) -
          Math.abs(b.arriving - TOUCH_SECONDS),
      );
    lamps.forEach((lamp, i) => {
      const item = lit[i],
        pedestal = item && pedestals.get(item.character.id);
      lamp.intensity = pedestal
        ? 1.1 *
          (quiet()
            ? quiet_light_at(item.arriving)
            : arrival_at(item.arriving).light)
        : 0;
      if (!pedestal) return;
      lamp.color.copy(pedestal.colour);
      lamp.position.set(
        item.place.x,
        item.place.y + PEDESTAL_HEIGHT + 0.25,
        item.place.z + 0.3,
      );
    });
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
      const row = family_rows(wanted.length).per_row;
      if (family && (!queue.length || waiting().length >= row)) release();
    }
    const delta = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
    last = now;
    if (playing) clock += delta;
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
    for (const item of present.values()) {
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
          movement,
          movement ? alive % (movement.frames / movement.fps) : 0,
          extra,
          alive,
        );
    }
    if (dropping() && !playing) arrivals = false; // held where it is
    shine();
    controls.update();
    renderer.render(scene, camera);
    if (family) place_signs();
    if (queue.length || arrivals || (movement && playing && !document.hidden))
      wake();
    else last = null;
  }

  function look(view) {
    const one = wanted[0]?.person,
      tall = one?.genes[kit.height.gene] ?? 1.3;
    if (family) {
      const { rows, per_row } = family_rows(wanted.length),
        wide = (per_row + 0.1) * SPACING;
      const middle = 0.72 + (rows - 1) * 0.24,
        tall = 1.6 + (rows - 1) * 0.6,
        // far enough for the front row, which looks widest, to fit from side to side
        need = Math.max(wide / Math.max(0.6, camera.aspect), tall);
      controls.target.set(0, middle, -(rows - 1) * 0.45);
      camera.position.set(0, middle + 0.45, need * 1.95 + 0.35);
    } else if (view === "head") {
      controls.target.set(0, tall * 0.86 + PEDESTAL_HEIGHT, 0);
      camera.position.set(0.45, tall * 0.9 + PEDESTAL_HEIGHT, 1.35);
    } else {
      controls.target.set(0, tall * 0.53 + PEDESTAL_HEIGHT / 2, 0);
      camera.position.set(0.9, tall * 0.7 + PEDESTAL_HEIGHT, 3.3);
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
  let down = null;
  const press = (event) => {
    down = [event.clientX, event.clientY];
  };
  const pick = (event) => {
    if (!family || !down) return;
    if (Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 5)
      return;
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
      const places = many
        ? family_places(people.length)
        : [{ x: 0, y: 0, z: 0 }];
      wanted = people.map((person, i) => ({
        person,
        place: places[i],
        key: JSON.stringify(person.genes),
      }));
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
      set_stage();
      report(queue.length ? "assembling" : "ready");
      wake();
    },
    /** Whoever is there drops onto the pedestals once more. */
    arrive() {
      if (queue.length) return;
      again();
      last = null;
      wake();
    },
    play(next) {
      const was = dropping();
      movement = next;
      clock = 0;
      rested = REPEAT_SECONDS; // a drop that is chosen starts at once
      if (was && !dropping())
        for (const item of present.values())
          if (item.arriving !== null && item.arriving !== -Infinity) {
            item.arriving = null;
            item.character.root.visible = true;
            pedestals.get(item.character.id)?.light(0);
          }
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
    look,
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
      tick(performance.now());
    },
    present,
    dispose() {
      disposed = true;
      if (frame !== null) cancelAnimationFrame(frame);
      watcher.disconnect();
      document.removeEventListener("visibilitychange", wake);
      canvas.removeEventListener("webglcontextlost", lost);
      controls.dispose();
      [...present.keys()].forEach(remove);
      materials.dispose();
      wanted = [];
      set_stage();
      make?.dispose();
      stone.dispose();
      signs.remove();
      ground.geometry.dispose();
      ground.material.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
