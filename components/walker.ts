import * as THREE from "three";

export type Pose = "idle" | "walk" | "run" | "air" | "glide";
export type Walker = {
  root: THREE.Group;
  hand: THREE.Object3D; // the lantern hangs here
  update: (pose: Pose, speed: number, dt: number, pitch: number) => void;
};

// a small fairgoer in 1915 clothes: straw boater, long coat, trousers. ~1.75 m
function makeCharacter() {
  const root = new THREE.Group();
  const m = (color: string, rough = 0.85) => new THREE.MeshStandardMaterial({ color, roughness: rough });
  const coat = m("#4b3a2c"), trousers = m("#2d2925"), skin = m("#d9a98a", 0.7), straw = m("#d8bd84", 0.9), band = m("#1d1b1a"), shirt = m("#efe8dc"), shoe = m("#1a1512", 0.5);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, y, z); mesh.castShadow = false; parent.add(mesh); return mesh;
  };
  // legs pivot at the hip so they can swing
  const legs: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.1, 0.86, 0); root.add(hip);
    add(new THREE.CapsuleGeometry(0.07, 0.68, 4, 8), trousers, hip, 0, -0.42, 0);
    add(new THREE.BoxGeometry(0.11, 0.07, 0.25), shoe, hip, 0, -0.83, -0.05);
    legs.push(hip);
  }
  const body = new THREE.Group(); root.add(body);
  // coat: flared skirt + body
  add(new THREE.LatheGeometry([[0, 0.55], [0.25, 0.55], [0.22, 0.95], [0.2, 1.35], [0.16, 1.48], [0, 1.5]].map(([x, y]) => new THREE.Vector2(x, y)), 14), coat, body);
  add(new THREE.CylinderGeometry(0.06, 0.07, 0.08, 10), shirt, body, 0, 1.52, 0); // collar
  const head = add(new THREE.SphereGeometry(0.11, 14, 12), skin, body, 0, 1.64, 0);
  head.scale.set(1, 1.1, 1);
  // a face hint (front is -z): eyes, nose, a 1915 moustache, ears, hair under the hat
  const dark = m("#241a14", 0.6), hair = m("#3a2a1e", 0.9);
  for (const s of [-1, 1]) {
    add(new THREE.SphereGeometry(0.014, 8, 6), dark, body, s * 0.038, 1.668, -0.098);
    add(new THREE.BoxGeometry(0.034, 0.008, 0.01), dark, body, s * 0.04, 1.692, -0.1); // brows
    add(new THREE.SphereGeometry(0.022, 8, 6), skin, body, s * 0.108, 1.645, 0).scale.set(0.5, 1, 0.8);
  }
  add(new THREE.ConeGeometry(0.016, 0.04, 6), skin, body, 0, 1.643, -0.112).rotation.x = -Math.PI / 2;
  add(new THREE.CapsuleGeometry(0.009, 0.05, 3, 6), hair, body, 0, 1.612, -0.104).rotation.z = Math.PI / 2;
  add(new THREE.SphereGeometry(0.112, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, body, 0, 1.655, 0.012).scale.set(1.02, 0.95, 1.02);
  // straw boater: flat crown + wide brim + black band
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.015, 20), straw, body, 0, 1.73, 0);
  add(new THREE.CylinderGeometry(0.115, 0.12, 0.08, 18), straw, body, 0, 1.78, 0);
  add(new THREE.CylinderGeometry(0.121, 0.121, 0.025, 18), band, body, 0, 1.755, 0);
  const arms: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * 0.22, 1.42, 0); body.add(sh);
    add(new THREE.CapsuleGeometry(0.055, 0.5, 4, 8), coat, sh, 0, -0.3, 0);
    add(new THREE.SphereGeometry(0.05, 8, 8), skin, sh, 0, -0.6, 0);
    sh.rotation.z = s * 0.06;
    arms.push(sh);
  }
  return { root, body, legs, arms };
}



// the procedural fairgoer, posed by hand: legs + arms swing with speed, arms spread to glide
export function proceduralWalker(): Walker {
  const ch = makeCharacter();
  let phase = 0;
  const hand = new THREE.Group(); hand.position.set(0, -0.62, 0.02); ch.arms[1].add(hand);
  return {
    root: ch.root, hand,
    update(pose, speed, dt, pitch) {
      const k = 1 - Math.exp(-dt * 10);
      if (pose === "glide") {
        ch.legs.forEach((l, i) => (l.rotation.x += ((i ? 0.12 : -0.05) - l.rotation.x) * k));
        ch.arms.forEach((a, i) => { a.rotation.x += (0 - a.rotation.x) * k; a.rotation.z += ((i ? 1 : -1) * 1.35 - a.rotation.z) * k; });
        ch.body.rotation.x += (-(Math.PI / 2 - 0.25) - pitch * 0.8 - ch.body.rotation.x) * k;
        ch.body.position.y += (0.9 - ch.body.position.y) * k;
        return;
      }
      ch.arms.forEach((a, i) => (a.rotation.z += ((i ? 1 : -1) * (pose === "air" ? 0.5 : 0.06) - a.rotation.z) * k));
      ch.body.position.y += (0 - ch.body.position.y) * k;
      phase += dt * speed * 2.0;
      const amp = pose === "air" ? 0.3 : Math.min(1, speed / 2) * (speed > 6 ? 0.85 : 0.55);
      ch.legs.forEach((l, i) => (l.rotation.x = Math.sin(phase + i * Math.PI) * amp));
      ch.arms.forEach((a, i) => (a.rotation.x = -Math.sin(phase + i * Math.PI) * amp * 0.8));
      ch.body.position.y += Math.abs(Math.sin(phase)) * 0.035 * amp;
      ch.body.rotation.x += (-Math.min(0.18, speed * 0.02) - ch.body.rotation.x) * k;
    },
  };
}
