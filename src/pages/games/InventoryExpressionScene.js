import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { ARKIT_BLENDSHAPES } from "@fracto/sdk/FractoExpressionCatalog.js";
import { load_inventory_model } from "./InventoryModelLoader.js";

const ARKIT = new Set(ARKIT_BLENDSHAPES);

/** Meshes of `root` with ARKit morph targets, and how many targets they carry. */
export function expression_targets(root) {
  const meshes = [];
  let names = new Set();
  root.traverse((node) => {
    const dictionary = node.morphTargetDictionary;
    if (!node.isMesh || !dictionary) return;
    const own = Object.keys(dictionary).filter((name) => ARKIT.has(name));
    if (!own.length) return;
    meshes.push(node);
    names = new Set([...names, ...own]);
  });
  return { meshes, count: names.size };
}

/**
 * Sets every ARKit morph target of `meshes` from `influences` (name → 0..1);
 * targets the expression does not name return to 0. Other targets are kept.
 */
export function apply_expression_influences(meshes, influences) {
  for (const mesh of meshes) {
    for (const [name, index] of Object.entries(mesh.morphTargetDictionary)) {
      if (ARKIT.has(name))
        mesh.morphTargetInfluences[index] = influences[name] ?? 0;
    }
  }
}

function dispose_tree(root) {
  root.traverse((node) => {
    node.geometry?.dispose();
    for (const material of [node.material].flat().filter(Boolean)) {
      for (const value of Object.values(material))
        if (value?.isTexture) value.dispose();
      material.dispose();
    }
  });
}

/**
 * A head-and-shoulders view of a character for expression previews. The
 * character is a catalog asset (`character` category); `apply` sets its face,
 * `snapshot` renders the current view to a PNG blob for thumbnails.
 */
export function create_expression_scene(host, { label, character, on_status }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-label", label);
  canvas.setAttribute("role", "img");
  canvas.tabIndex = 0;
  host.prepend(canvas);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8a8f94);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
  const controls = new OrbitControls(camera, canvas);
  controls.listenToKeyEvents(canvas);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x5d5a55, 1.6));
  const key = new THREE.DirectionalLight(0xfff3e6, 2.4);
  const fill = new THREE.DirectionalLight(0xdfe8ff, 0.9);
  scene.add(key, fill);
  let disposed = false,
    targets = { meshes: [], count: 0 },
    influences = {},
    model = null;
  const render = () => {
    if (!disposed) renderer.render(scene, camera);
  };
  controls.addEventListener("change", render);
  const resize = () => {
    const { width, height } = host.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    render();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  load_inventory_model(character, render, () => {
    if (!disposed) on_status("expression_error");
  })
    .then((loaded) => {
      if (disposed) return dispose_tree(loaded);
      model = loaded;
      scene.add(loaded);
      const bounds = new THREE.Box3().setFromObject(loaded, true);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      // Characters stand on +Y facing +Z (glTF); frame the head.
      const height = size.y || 1;
      const face = new THREE.Vector3(
        center.x,
        bounds.max.y - height * 0.075,
        center.z,
      );
      const distance = (height * 0.12) / Math.tan(THREE.MathUtils.degToRad(15));
      camera.position.set(face.x, face.y + height * 0.005, face.z + distance);
      camera.near = distance / 100;
      camera.far = distance * 50;
      camera.updateProjectionMatrix();
      controls.target.copy(face);
      controls.minDistance = distance * 0.3;
      controls.maxDistance = distance * 6;
      key.position.set(face.x - 1, face.y + 1.2, face.z + 2);
      fill.position.set(face.x + 1.5, face.y + 0.2, face.z + 1);
      controls.update();
      targets = expression_targets(loaded);
      apply_expression_influences(targets.meshes, influences);
      render();
      on_status(targets.count ? "ready" : "expression_no_morphs");
    })
    .catch(() => {
      if (!disposed) on_status("expression_error");
    });
  return {
    apply(next) {
      influences = next;
      apply_expression_influences(targets.meshes, influences);
      render();
    },
    snapshot() {
      render();
      return new Promise((resolve, reject) =>
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error("snapshot"))),
          "image/png",
        ),
      );
    },
    dispose() {
      disposed = true;
      observer.disconnect();
      controls.dispose();
      if (model) dispose_tree(model);
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
