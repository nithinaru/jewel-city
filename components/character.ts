import { STATS } from "@/lib/stats";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { proceduralWalker, type Pose, type Walker } from "./walker";

// the little lantern you carry: a brass frame round a glowing glass. glow set by Player per look
export const lanternGlow = new THREE.MeshStandardMaterial({ color: "#f3e3c0", emissive: "#ffc27a", emissiveIntensity: 0, roughness: 0.3 });
function lanternMesh() {
  const g = new THREE.Group(), brass = new THREE.MeshStandardMaterial({ color: "#6b5330", metalness: 0.7, roughness: 0.45 });
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.12, 8), lanternGlow); glass.position.y = -0.12;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.05, 8), brass); cap.position.y = -0.035;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 8), brass); base.position.y = -0.19;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.005, 4, 10), brass); ring.position.y = 0.0;
  g.add(glass, cap, base, ring);
  g.traverse((o) => { o.castShadow = false; });
  return g;
}

// clothes painted per vertex off the bind pose (a t-pose, 1.8 m, facing +z): brown wool coat down past the
// hips, dark trousers, black shoes, white collar, skin on face + hands, hair at the back of the head
const C = {
  coat: new THREE.Color("#4a3627"), trousers: new THREE.Color("#2b2723"), shoe: new THREE.Color("#151210"),
  skin: new THREE.Color("#d2a184"), hair: new THREE.Color("#3a2a1e"), collar: new THREE.Color("#ece4d6"), tie: new THREE.Color("#5b1f1c"),
};
function dress(geo: THREE.BufferGeometry) {
  const p = geo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(x);
    if (y < 0.09) c.copy(C.shoe);
    else if (ax > 0.68) c.copy(C.skin); // hands
    else if (y > 1.5) c.copy(y > 1.68 || z < -0.02 ? C.hair : C.skin); // head: face in front, hair behind + on top
    else if (y > 1.43 && ax < 0.09) c.copy(C.collar);
    else if (y > 1.1 && y < 1.43 && ax < 0.025 && z > 0.06) c.copy(C.tie);
    else if (y > 0.62) c.copy(C.coat); // coat, sleeves and the skirt over the thighs
    else c.copy(C.trousers);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
}

const findBone = (root: THREE.Object3D, re: RegExp) => {
  let hit: THREE.Object3D | null = null;
  root.traverse((o) => { if (!hit && (o as THREE.Bone).isBone && re.test(o.name)) hit = o; });
  return hit as THREE.Object3D | null;
};

function hat() {
  const g = new THREE.Group(), straw = new THREE.MeshStandardMaterial({ color: "#d8bd84", roughness: 0.9 }), band = new THREE.MeshStandardMaterial({ color: "#1d1b1a", roughness: 0.8 });
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.012, 24), straw);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.11, 0.075, 20), straw); crown.position.y = 0.043;
  const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.024, 20), band); ribbon.position.y = 0.02;
  g.add(brim, crown, ribbon);
  g.traverse((o) => { o.castShadow = false; });
  return g;
}

// the coat's skirt: a flared open cone hung from the hips, so the silhouette reads "long coat", not "suit"
function skirt() {
  const pts = [[0.165, 0.0], [0.175, -0.12], [0.19, -0.27], [0.2, -0.36]].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, 18);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: C.coat, roughness: 0.88, side: THREE.DoubleSide }));
  m.castShadow = false;
  m.scale.set(1, 1, 0.8);
  return m;
}

async function gltfWalker(): Promise<Walker> {
  const gltf = await new GLTFLoader().loadAsync("/models/xbot.glb");
  const model = gltf.scene;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 });
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh) return;
    m.geometry = m.geometry.clone(); dress(m.geometry);
    m.material = mat; m.castShadow = false; m.receiveShadow = true;
    m.frustumCulled = false; // skinned bounds don't follow the animation
  });
  model.rotation.y = Math.PI; // the model faces +z, our walker faces -z
  const root = new THREE.Group(); root.add(model);
  const head = findBone(model, /Head$/), hips = findBone(model, /Hips$/), rHand = findBone(model, /RightHand$/);
  const lArm = findBone(model, /LeftArm$/), rArm = findBone(model, /RightArm$/), spine = findBone(model, /Spine$/);
  // bones are in centimeters under a 0.01-scaled armature: compensate attached props
  const boneScale = (b: THREE.Object3D) => { const s = new THREE.Vector3(); b.updateWorldMatrix(true, false); b.getWorldScale(s); return 1 / s.x; };
  if (head) { const h = hat(); h.scale.setScalar(boneScale(head)); h.position.set(0, 0.13 * boneScale(head), 0.005 * boneScale(head)); h.rotation.x = -0.12; head.add(h); }
  if (hips) { const s = skirt(); s.scale.multiplyScalar(boneScale(hips)); s.position.y = 0.06 * boneScale(hips); hips.add(s); }
  const hand = new THREE.Group();
  if (rHand) { const k = boneScale(rHand); hand.scale.setScalar(k); hand.position.set(0, 0.08 * k, 0.02 * k); rHand.add(hand); }
  else root.add(hand);

  const mixer = new THREE.AnimationMixer(model);
  const clip = (n: string) => gltf.animations.find((a) => a.name === n)!;
  const acts = { idle: mixer.clipAction(clip("idle")), walk: mixer.clipAction(clip("walk")), run: mixer.clipAction(clip("run")) };
  for (const a of Object.values(acts)) { a.play(); a.setEffectiveWeight(0); }
  acts.idle.setEffectiveWeight(1);
  const w = { idle: 1, walk: 0, run: 0 };
  let glide = 0;
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  return {
    root, hand,
    update(pose: Pose, speed: number, dt: number, pitch: number) {
      // blend idle / walk / run by speed, with the clips' playback matched to how fast you're actually going
      const target = pose === "glide" || pose === "air" ? { idle: 1, walk: 0, run: 0 }
        : speed < 0.3 ? { idle: 1, walk: 0, run: 0 }
        : speed < 5.5 ? { idle: 0, walk: 1, run: 0 }
        : { idle: 0, walk: 0, run: 1 };
      const k = 1 - Math.exp(-dt * 8);
      for (const n of ["idle", "walk", "run"] as const) { w[n] += (target[n] - w[n]) * k; acts[n].setEffectiveWeight(w[n]); }
      acts.walk.timeScale = THREE.MathUtils.clamp(speed / 1.6, 0.6, 2.4);
      acts.run.timeScale = THREE.MathUtils.clamp(speed / 6.5, 0.8, 1.6);
      mixer.update(dt);
      // the glide pose on top of the animation: arms out like wings, body laid forward with the dive
      glide += ((pose === "glide" ? 1 : 0) - glide) * (1 - Math.exp(-dt * 6));
      if (glide > 0.01) {
        for (const [b, s] of [[lArm, 1], [rArm, -1]] as const) {
          if (!b) continue;
          q.setFromEuler(e.set(0, 0, s * 1.1)); b.quaternion.slerp(q, glide);
        }
        if (spine) spine.rotation.x += 0.15 * glide;
      }
      model.rotation.x = glide * (Math.PI / 2 - 0.35 + pitch * 0.7);
      model.position.y = glide * 0.9;
    },
  };
}

// one walker for the whole app. starts as the hand-built fairgoer, swaps to the rigged one once it loads
let w: Walker | null = null;
let real: Walker | null = null;
export const getWalker = (): Walker => {
  if (w) return w;
  const proc = proceduralWalker();
  proc.hand.add(lanternMesh());
  const root = new THREE.Group();
  root.add(proc.root);
  w = {
    root,
    get hand() { return real ? real.hand : proc.hand; },
    update(pose, speed, dt, pitch) { (real ?? proc).update(pose, speed, dt, pitch); },
  } as Walker;
  if (typeof window !== "undefined") {
    gltfWalker().then((r) => {
      r.hand.add(lanternMesh());
      root.remove(proc.root); root.add(r.root);
      real = r;
      STATS.model = "rigged";
    }).catch((err) => console.warn("[jc] character didn't load, keeping the simple one", err));
  }
  return w;
};
