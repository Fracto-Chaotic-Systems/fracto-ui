import { AnimationMixer } from "three";

// Bind to the untouched loader root; framing/scaling belongs to its parent.
// One authored clip plays at a time so alternative actions are never blended.
export function create_inventory_animation(root) {
  const clips = root.animations || [];
  const mixer = clips.length ? new AnimationMixer(root) : null;
  let selected = null;
  const play = (clip) => {
    mixer.stopAllAction();
    selected = clip;
    if (clip) mixer.clipAction(clip).reset().play();
    mixer.update(0);
  };
  if (mixer) play(clips[0]);
  return {
    count: clips.length,
    names: clips.map((clip) => clip.name),
    /** Plays the clip of that name from its start; null stops at rest, undefined plays the first. */
    select(name) {
      if (!mixer) return;
      const clip =
        name === null
          ? null
          : (clips.find((item) => item.name === name) ?? clips[0]);
      if (clip !== selected) play(clip);
    },
    update(delta) {
      mixer?.update(delta);
    },
    dispose() {
      mixer?.stopAllAction();
      mixer?.uncacheRoot(root);
    },
  };
}
