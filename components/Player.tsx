"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect } from "react";
import * as THREE from "three";
import { G, hooks, set, useGame } from "@/lib/game";
import { nearestCard } from "@/lib/cards";
import { BORDER, distance, inside, resolve } from "@/lib/colliders";
import { bindInput, input } from "@/lib/input";

// a small fairgoer in 1915 clothes: straw boater, long coat, trousers. ~1.75 m
function makeCharacter() {
  const root = new THREE.Group();
  const m = (color: string, rough = 0.85) => new THREE.MeshStandardMaterial({ color, roughness: rough });
  const coat = m("#4b3a2c"), trousers = m("#2d2925"), skin = m("#d9a98a", 0.7), straw = m("#d8bd84", 0.9), band = m("#1d1b1a"), shirt = m("#efe8dc"), shoe = m("#1a1512", 0.5);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, y, z); mesh.castShadow = true; parent.add(mesh); return mesh;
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

export const CAM = { dist: 5.2, height: 1.55, fov: 55, radius: 0.35 };
export const MOVE = { walk: 2.6, run: 6.0, radius: 0.35 };

// one walker for the whole app (built on first use, client only)
let built: ReturnType<typeof makeCharacter> | null = null;
const character = () => (built ??= makeCharacter());

// controller state that isn't part of the shared game state
const S = {
  vel: new THREE.Vector2(),
  heading: G.yaw, // where the walker faces (the camera can look elsewhere)
  phase: 0,
  target: new THREE.Vector3(), // smoothed camera target
  camDist: CAM.dist,
  snap: true,
};

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export default function Player() {
  const started = useGame((g) => g.started);
  const { camera, size, gl } = useThree();

  useEffect(() => bindInput(gl.domElement), [gl]);

  useEffect(() => {
    const v = new THREE.Vector3();
    hooks.project = (x, y, z) => {
      v.set(x, y, z).project(camera);
      return { x: (v.x * 0.5 + 0.5) * size.width, y: (-v.y * 0.5 + 0.5) * size.height };
    };
    hooks.inside = inside;
    hooks.teleport = (x, z, yaw) => {
      G.player.set(x, 0, z); G.yaw = yaw; S.heading = yaw; S.vel.set(0, 0); S.snap = true;
    };
  }, [camera, size]);

  useFrame((state, dt) => {
    const ch = character(), cam = state.camera as THREE.PerspectiveCamera;
    const t = Math.min(dt, 0.1);
    ch.root.visible = G.character && started;
    if (!started || G.film) { G.camera.copy(cam.position); return; } // film mode flies its own camera

    // --- look: drag turns the view
    G.yaw = wrap(G.yaw - input.look.dx * 0.005);
    G.pitch = THREE.MathUtils.clamp(G.pitch + input.look.dy * 0.004, -0.45, 0.85);
    input.look.dx = 0; input.look.dy = 0;

    // --- move relative to where the camera looks
    const k = input.keys;
    let fwd = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
    let side = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    fwd += input.stick.y; side += input.stick.x;
    const run = k.has("ShiftLeft") || k.has("ShiftRight") || Math.hypot(input.stick.x, input.stick.y) > 0.92;
    const fx = -Math.sin(G.yaw), fz = -Math.cos(G.yaw);
    let wx = fx * fwd - fz * side, wz = fz * fwd + fx * side;
    const wl = Math.hypot(wx, wz);
    if (wl > 1) { wx /= wl; wz /= wl; }
    // soft border: past r0 you slow down and your heading bends sideways and back in. never a dead stop
    const bdx = G.player.x - BORDER.x, bdz = G.player.z - BORDER.z, br = Math.hypot(bdx, bdz) || 1;
    const u = THREE.MathUtils.clamp((br - BORDER.r0) / (BORDER.r1 - BORDER.r0), 0, 1);
    const nx = bdx / br, nz = bdz / br;
    if (u > 0) {
      const out = wx * nx + wz * nz;
      if (out > 0) {
        const tx = -nz, tz = nx, side = wx * tx + wz * tz >= 0 ? 1 : -1, keep = (1 - u) * (1 - u);
        wx += -nx * out * (1 - keep) + tx * side * out * u * 0.9;
        wz += -nz * out * (1 - keep) + tz * side * out * u * 0.9;
      }
    }
    const top = (run ? MOVE.run : MOVE.walk) * (1 - 0.65 * u);
    const ease = 1 - Math.exp(-t * 9);
    S.vel.x += (wx * top - S.vel.x) * ease;
    S.vel.y += (wz * top - S.vel.y) * ease;

    // substeps so fast frames can't tunnel through thin walls
    const stepLen = S.vel.length() * t, n = Math.max(1, Math.ceil(stepLen / 0.15));
    let px = G.player.x, pz = G.player.z;
    for (let i = 0; i < n; i++) [px, pz] = resolve(px + (S.vel.x * t) / n, pz + (S.vel.y * t) / n, MOVE.radius);
    if (u > 0) { // a gentle current back toward the fair
      px -= nx * (0.3 + 2.4 * u) * t; pz -= nz * (0.3 + 2.4 * u) * t;
      const r = Math.hypot(px - BORDER.x, pz - BORDER.z), lim = BORDER.r1 - 2;
      if (r > lim) { px = BORDER.x + ((px - BORDER.x) * lim) / r; pz = BORDER.z + ((pz - BORDER.z) * lim) / r; }
    }
    // real speed after collisions (walking into a wall shouldn't animate a sprint)
    G.speed = t > 0 ? Math.hypot(px - G.player.x, pz - G.player.z) / t : 0;
    set("card", nearestCard(G.player.x, G.player.z, G.era, G.card));
    G.player.x = px; G.player.z = pz;

    // --- walker: turn toward where it's going, swing legs + arms with speed
    if (G.speed > 0.15) S.heading += wrap(Math.atan2(-S.vel.x, -S.vel.y) - S.heading) * (1 - Math.exp(-t * 10));
    ch.root.position.copy(G.player);
    ch.root.rotation.y = S.heading;
    S.phase += t * G.speed * 2.4;
    const amp = Math.min(1, G.speed / 1.8) * (G.speed > 3.5 ? 0.7 : 0.5);
    ch.legs.forEach((l, i) => (l.rotation.x = Math.sin(S.phase + i * Math.PI) * amp));
    ch.arms.forEach((a, i) => (a.rotation.x = -Math.sin(S.phase + i * Math.PI) * amp * 0.8));
    ch.body.position.y = Math.abs(Math.sin(S.phase)) * 0.035 * amp;
    ch.body.rotation.x = -Math.min(0.12, G.speed * 0.018); // lean into a run

    // --- camera: orbit behind, smoothed target, pulled in before it can enter a wall
    // portrait phones: keep at least ~48° across, or you'd see a sliver and lose the tower's top
    const aspect = size.width / size.height, minV = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(24)) / aspect));
    const fov = Math.min(85, Math.max(CAM.fov, minV));
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    const want = new THREE.Vector3(G.player.x, CAM.height, G.player.z);
    if (S.snap) { S.target.copy(want); S.camDist = CAM.dist; S.snap = false; }
    else S.target.lerp(want, 1 - Math.exp(-t * 12));
    const bx = Math.sin(G.yaw) * Math.cos(G.pitch), by = Math.sin(G.pitch), bz = Math.cos(G.yaw) * Math.cos(G.pitch);
    // camera sits behind and a little above; pitching up (looking up) lowers it toward the ground
    // pulled in close (wall behind), it rises to look over the walker's head instead of into their back
    const camY = (d: number) => S.target.y + 0.45 - by * d * 0.55 + Math.max(0, CAM.dist - d) * 0.22;
    let free = CAM.dist;
    for (let d = 0.3; d <= CAM.dist; d += 0.2) {
      const x = S.target.x + bx * d, z = S.target.z + bz * d;
      if (distance(x, z, camY(d) - 0.3, 1) < CAM.radius) { free = Math.max(0.3, d - 0.2); break; }
    }
    S.camDist = free < S.camDist ? free : S.camDist + (free - S.camDist) * (1 - Math.exp(-t * 4));
    const d = S.camDist;
    cam.position.set(S.target.x + bx * d, Math.max(0.35, camY(d)), S.target.z + bz * d);
    cam.lookAt(S.target.x - bx * 8, S.target.y + 0.2 + Math.tan(G.pitch) * 8 * 0.9, S.target.z - bz * 8);
    G.camera.copy(cam.position);
    // camera jammed right up against the walker: hide them rather than fill the screen with a coat
    ch.root.visible = G.character && d > 1.15;
  });

  return <primitive object={character().root} />;
}
