"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect } from "react";
import * as THREE from "three";
import { G, hooks, useGame } from "@/lib/game";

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
  // coat: flared skirt + body
  add(new THREE.LatheGeometry([[0, 0.55], [0.25, 0.55], [0.22, 0.95], [0.2, 1.35], [0.16, 1.48], [0, 1.5]].map(([x, y]) => new THREE.Vector2(x, y)), 14), coat, root);
  add(new THREE.CylinderGeometry(0.06, 0.07, 0.08, 10), shirt, root, 0, 1.52, 0); // collar
  const head = add(new THREE.SphereGeometry(0.11, 14, 12), skin, root, 0, 1.64, 0);
  head.scale.set(1, 1.1, 1);
  // straw boater: flat crown + wide brim + black band
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.015, 20), straw, root, 0, 1.73, 0);
  add(new THREE.CylinderGeometry(0.115, 0.12, 0.08, 18), straw, root, 0, 1.78, 0);
  add(new THREE.CylinderGeometry(0.121, 0.121, 0.025, 18), band, root, 0, 1.755, 0);
  const arms: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * 0.22, 1.42, 0); root.add(sh);
    add(new THREE.CapsuleGeometry(0.055, 0.5, 4, 8), coat, sh, 0, -0.3, 0);
    add(new THREE.SphereGeometry(0.05, 8, 8), skin, sh, 0, -0.6, 0);
    sh.rotation.z = s * 0.06;
    arms.push(sh);
  }
  return { root, legs, arms };
}

export const CAM = { dist: 5.2, height: 1.55, fov: 55 };

// one walker for the whole app (built on first use, client only)
let built: ReturnType<typeof makeCharacter> | null = null;
const character = () => (built ??= makeCharacter());

export default function Player() {
  const started = useGame((g) => g.started);
  const { camera, size } = useThree();

  // screen projection for tests + ui
  useEffect(() => {
    const v = new THREE.Vector3();
    hooks.project = (x, y, z) => {
      v.set(x, y, z).project(camera);
      return { x: (v.x * 0.5 + 0.5) * size.width, y: (-v.y * 0.5 + 0.5) * size.height };
    };
  }, [camera, size]);

  useFrame((state, dt) => {
    const ch = character(), camera = state.camera;
    const t = Math.min(dt, 0.1);
    ch.root.visible = G.character && started;
    ch.root.position.copy(G.player);
    ch.root.rotation.y = G.yaw;
    // walk cycle from speed; settles back to standing
    const phase = (ch.root.userData.phase = (ch.root.userData.phase ?? 0) + t * G.speed * 2.6);
    const amp = Math.min(1, G.speed / 1.6) * (G.speed > 3 ? 0.75 : 0.5);
    ch.legs.forEach((l, i) => (l.rotation.x = Math.sin(phase + i * Math.PI) * amp));
    ch.arms.forEach((a, i) => (a.rotation.x = -Math.sin(phase + i * Math.PI) * amp * 0.8));

    if (!started) { G.camera.copy(camera.position); return; }
    const cam = camera as THREE.PerspectiveCamera;
    if (cam.fov !== CAM.fov) { cam.fov = CAM.fov; cam.updateProjectionMatrix(); }
    // orbit behind the player: yaw around, pitch tilts the view
    const target = new THREE.Vector3(G.player.x, G.player.y + CAM.height, G.player.z);
    const back = new THREE.Vector3(Math.sin(G.yaw), 0, Math.cos(G.yaw));
    const want = target.clone().addScaledVector(back, CAM.dist * Math.cos(G.pitch * 0.5)).add(new THREE.Vector3(0, 0.5 - Math.sin(G.pitch) * 1.2, 0));
    want.y = Math.max(want.y, 0.4);
    cam.position.copy(want);
    const look = target.clone().addScaledVector(back, -10).add(new THREE.Vector3(0, Math.tan(G.pitch) * 10, 0));
    cam.lookAt(look);
    G.camera.copy(cam.position);
  });

  return <primitive object={character().root} />;
}
