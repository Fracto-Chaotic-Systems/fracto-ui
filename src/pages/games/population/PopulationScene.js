import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { create_character, create_kit_materials } from "./KitCharacter.js";

const SPACING = 0.85; // metres between neighbours in a family line-up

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
      y: row * 0.45,
      z: -row * 0.9,
    };
  });
}

/**
 * Shows one individual, or a whole family, assembled live from the kit.
 * `show(people, { family })` replaces who is there; `play(movement)` moves them all.
 */
export function create_population_scene(
  host,
  { kit, file_url, label, on_status, on_pick },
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

  const present = new Map(); // id → { character, key, place }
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
    failed = false;
  const report = (name) => !disposed && on_status?.(name);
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
    for (const { character, sign } of present.values()) {
      if (!sign) continue;
      spot.copy(character.root.position);
      spot.y += character.height * 0.6;
      spot.project(camera);
      sign.style.transform = `translate(-50%, -50%) translate(${((spot.x + 1) / 2) * w}px, ${((1 - spot.y) / 2) * h}px)`;
    }
  };

  const remove = (id) => {
    present.get(id)?.character.dispose();
    present.get(id)?.sign?.remove();
    present.delete(id);
  };
  const build = ({ person, place, key: version }) => {
    const character = create_character(kit, materials, person, {
      faces: !family,
    });
    remove(person.id);
    character.root.position.set(place.x, place.y, place.z);
    character.root.userData.id = person.id;
    scene.add(character.root);
    let sign = null;
    if (family) {
      sign = document.createElement("span");
      sign.textContent = person.id;
      signs.append(sign);
    }
    present.set(person.id, { character, key: version, place, sign });
    // in a family nobody moves in step
    character.offset = family ? ((person.individual ?? 0) * 0.37) % 3 : 0;
  };

  function tick(now) {
    frame = null;
    if (disposed) return;
    if (queue.length) {
      try {
        build(queue.shift());
      } catch (error) {
        console.error(error);
        failed = true;
        queue = [];
      }
      report(failed ? "failed" : queue.length ? "assembling" : "ready");
    }
    const delta = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
    last = now;
    if (playing) clock += delta;
    for (const { character } of present.values()) {
      const length = movement ? movement.frames / movement.fps : 1;
      character.play(
        movement,
        movement ? (clock + character.offset) % length : 0,
        extra,
        clock + character.offset,
      );
    }
    controls.update();
    renderer.render(scene, camera);
    if (family) place_signs();
    if (queue.length || (movement && playing && !document.hidden)) wake();
    else last = null;
  }

  function look(view) {
    const one = wanted[0]?.person,
      tall = one?.genes[kit.height.gene] ?? 1.3;
    if (family) {
      const { rows, per_row } = family_rows(wanted.length),
        wide = (per_row + 0.1) * SPACING;
      const middle = 0.72 + (rows - 1) * 0.24,
        tall = 1.75 + rows * 0.5,
        // far enough for the front row, which looks widest, to fit from side to side
        need = Math.max(wide / Math.max(0.6, camera.aspect), tall);
      controls.target.set(0, middle, -(rows - 1) * 0.45);
      camera.position.set(0, middle + 0.45, need * 1.95 + 0.35);
    } else if (view === "head") {
      controls.target.set(0, tall * 0.86, 0);
      camera.position.set(0.45, tall * 0.9, 1.35);
    } else {
      controls.target.set(0, tall * 0.53, 0);
      camera.position.set(0.9, tall * 0.7, 3.1);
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
      report(queue.length ? "assembling" : "ready");
      wake();
    },
    play(next) {
      movement = next;
      clock = 0;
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
      signs.remove();
      ground.geometry.dispose();
      ground.material.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
