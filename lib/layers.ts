import type * as THREE from "three";

// layer 1 = backdrop: drawn by the main camera, skipped by the pool mirror's extra render and by the sun's
// shadow map (the far city, the forest, boats, fog, gems, 2026 street props). layers don't inherit, so tag the tree
export const BACKDROP = 1;
export function backdrop<T extends THREE.Object3D>(root: T): T {
  root.traverse((o) => { o.layers.set(BACKDROP); });
  return root;
}

// layer 2 = drawn by the camera and the sun's shadows, but not by the pool mirrors (crowds, small props)
export const NO_MIRROR = 2;
export function mirrorSkip<T extends THREE.Object3D>(root: T): T {
  root.traverse((o) => { o.layers.set(NO_MIRROR); });
  return root;
}
