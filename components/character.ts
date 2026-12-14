import * as THREE from "three";
import { proceduralWalker, type Walker } from "./walker";

// the little lantern you carry: a brass frame round a glowing glass. glow set by Player per look
export const lanternGlow = new THREE.MeshStandardMaterial({ color: "#f3e3c0", emissive: "#ffc27a", emissiveIntensity: 0, roughness: 0.3 });
function lanternMesh() {
  const g = new THREE.Group(), brass = new THREE.MeshStandardMaterial({ color: "#6b5330", metalness: 0.7, roughness: 0.45 });
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.12, 8), lanternGlow); glass.position.y = -0.12;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.05, 8), brass); cap.position.y = -0.035;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 8), brass); base.position.y = -0.19;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.005, 4, 10), brass); ring.position.y = 0.0;
  g.add(glass, cap, base, ring);
  return g;
}

// one walker for the whole app (built on first use, client only)
let w: Walker | null = null;
export const getWalker = () => {
  if (w) return w;
  w = proceduralWalker();
  w.hand.add(lanternMesh());
  return w;
};
