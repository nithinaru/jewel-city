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
  let glide = 0, air = 0, land = 0, lastPose: Pose = "idle", time = 0, lastY = 0, vy = 0;
  const q = new THREE.Quaternion(), e = new THREE.Euler(), wp = new THREE.Vector3();
  const L = {
    lUp: findBone(model, /LeftUpLeg$/), rUp: findBone(model, /RightUpLeg$/), lLeg: findBone(model, /LeftLeg$/), rLeg: findBone(model, /RightLeg$/),
    lFoot: findBone(model, /LeftFoot$/), rFoot: findBone(model, /RightFoot$/), lFore: findBone(model, /LeftForeArm$/), rFore: findBone(model, /RightForeArm$/),
    neck: findBone(model, /Neck$/), chest: findBone(model, /Spine2$/),
  };
  // bend a bone on top of whatever the clip set (local axes, radians, scaled by weight)
  const bend = (b: THREE.Object3D | null, x: number, y: number, z: number, k: number) => { if (!b || k < 0.002) return; q.setFromEuler(e.set(x * k, y * k, z * k)); b.quaternion.multiply(q); };
  const legs = (hip: number, knee: number, foot: number, k: number, splay = 0) => {
    bend(L.lUp, hip, 0, splay, k); bend(L.rUp, hip, 0, -splay, k);
    bend(L.lLeg, knee, 0, 0, k); bend(L.rLeg, knee, 0, 0, k);
    bend(L.lFoot, foot, 0, 0, k); bend(L.rFoot, foot, 0, 0, k);
  };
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
      time += dt;
      root.getWorldPosition(wp);
      if (dt > 0) vy += ((wp.y - lastY) / dt - vy) * Math.min(1, dt * 12);
      lastY = wp.y;
      // touching down from a jump or a glide: a quick knee-bend that soaks up the landing
      const grounded = pose !== "air" && pose !== "glide";
      if (grounded && (lastPose === "air" || lastPose === "glide")) land = 1;
      lastPose = pose;
      land = Math.max(0, land - dt / 0.32);
      air += ((pose === "air" ? 1 : 0) - air) * (1 - Math.exp(-dt * 14));
      glide += ((pose === "glide" ? 1 : 0) - glide) * (1 - Math.exp(-dt * 6));
      // in the air: knees drawn up on the way up, legs reaching for the ground on the way down, arms out for balance
      if (air > 0.01) {
        const tuck = THREE.MathUtils.clamp(0.55 + vy * 0.09, 0.2, 1);
        legs(-1.0 * tuck, 1.7 * tuck, -0.45 * tuck, air, 0.06);
        bend(lArm, 0, 0, 0.45, air); bend(rArm, 0, 0, -0.45, air);
        bend(L.lFore, 0, 0, 0.5, air); bend(L.rFore, 0, 0, -0.5, air);
        bend(spine, 0.18 * tuck, 0, 0, air);
      }
      const squash = Math.sin(Math.min(1, land) * Math.PI) * (land > 0 ? 1 : 0);
      if (squash > 0.01) { legs(-0.75, 1.35, -0.6, squash); bend(spine, 0.25, 0, 0, squash); }
      // gliding, superman style: face down and head first, right fist punched out past the head, left arm along
      // the side, chest up and head up to see where you're going, legs straight back together with pointed toes.
      // a little wind flutter so it never looks frozen
      if (glide > 0.01) {
        const flut = Math.sin(time * 9) * 0.025 + Math.sin(time * 3.1) * 0.03;
        if (rArm) { q.setFromEuler(e.set(0, 0, -1.5 - flut)); rArm.quaternion.slerp(q, glide); } // rest is a t-pose: -z swings the right arm up past the head
        if (lArm) { q.setFromEuler(e.set(0, 0, -1.3 - flut)); lArm.quaternion.slerp(q, glide); } // and -z drops the left one to the side
        if (L.rFore) L.rFore.quaternion.slerp(q.identity(), glide);
        bend(L.lFore, 0, 0.2, 0.25, glide);
        legs(0.05, 0.12 + Math.sin(time * 2.3) * 0.05, 0.85, glide, 0.02);
        bend(spine, -0.18, 0, 0, glide); bend(L.chest, -0.1, 0, 0, glide);
        bend(L.neck, -0.45, 0, 0, glide); bend(head, -0.3, 0, 0, glide);
      }
      model.rotation.x = -glide * (Math.PI / 2 - 0.12 - THREE.MathUtils.clamp(pitch, -0.8, 0.8) * 0.45); // tip forward: face down, head first
      model.position.y = glide * 1.0 - squash * 0.16 * (1 - glide);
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
