import * as THREE from "three";

// A model that wants the lights of its own fires to throw shadows says which of its
// nodes cast them (glTF `extras.casts_shadow`, as the torch rooms do for torches and
// doorway). All its surfaces receive them. Returns the number of casters; without any,
// nothing changes, and no shadow map is ever drawn.
export function cast_marked_shadows(renderer, model) {
  const marked = new Set();
  model.traverse((node) => {
    if (node.userData.casts_shadow)
      node.traverse((part) => part.isMesh && marked.add(part));
  });
  if (!marked.size) return 0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  model.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = marked.has(node);
    node.receiveShadow = true;
  });
  return marked.size;
}

// Eight fires draw their shadows anew for six directions each. Their flames drift
// slowly, so in each picture only `each` of them do, by turns: `next()` before a
// picture, `all()` when something else has changed.
export function shadow_turns(root, each = 2) {
  const shadows = [];
  root.traverse(
    (node) => node.isLight && node.castShadow && shadows.push(node.shadow),
  );
  const all = () => {
    for (const shadow of shadows) shadow.needsUpdate = true;
  };
  for (const shadow of shadows) shadow.autoUpdate = false;
  all();
  let turn = 0;
  return {
    all,
    next() {
      for (let i = 0; i < Math.min(each, shadows.length); i++)
        shadows[turn++ % shadows.length].needsUpdate = true;
    },
  };
}
