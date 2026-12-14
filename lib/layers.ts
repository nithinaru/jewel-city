import type * as THREE from "three";

// layer 1 = backdrop: drawn by the main camera, skipped by the pool mirror's extra render and by the sun's
// shadow map (the far city, the forest, boats, fog, gems, 2026 street props). layers don't inherit, so tag the tree
export const BACKDROP = 1;
export function backdrop<T extends THREE.Object3D>(root: T): T {
  root.traverse((o) => { o.layers.set(BACKDROP); });
  return root;
}
