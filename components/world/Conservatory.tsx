"use client";
import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { tagEra } from "@/lib/era";
import { Builder } from "@/lib/builder";
import { finish } from "@/lib/materials";
import { addRoofPoly, registerSolid } from "@/lib/solid";
import { leafMaterial, leafyTree } from "@/lib/trees";
import { STATS } from "@/lib/stats";
import world from "@/lib/world.json";
import { HORT_DRUM } from "./Palaces";
import { palmGeometry, type PalmKind } from "./Gardens";
import { bedMaterial, instanced, man, peopleMaterial, woman, child, MEN, WOMEN, KIDS, type Inst } from "./Expo";
import { waterMaterial } from "./Bay";

// under the great glass dome of the palace of horticulture, 1915: the blue book gives "the great glass dome, 180
// feet in height and 152 feet in diameter"; inside, a tropical garden: palms, tree ferns, beds of flowers round
// a pool, paths for the crowds. you come in from the gardens on the south side or from the north
const [X, Z] = world.horticulture.pos;
const R = world.horticulture.domeD / 2, IN = HORT_DRUM - 1.6;
let seed = 1915;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <V,>(a: V[]) => a[Math.floor(rnd() * a.length)];

let built: { group: THREE.Group; solid: THREE.Group } | null = null;
function build() {
  if (built) return built;
  seed = 1915;
  const group = new THREE.Group(), solid = new THREE.Group();
  const hb = new Builder(), sb = new Builder();
  const tile = finish({ color: "#b9a68a", grain: 0.06, grainScale: 0.5, roughness: 0.8 });
  const earth = finish({ color: "#4a3a28", grain: 0.15, grainScale: 1.5, roughness: 1 });
  const rim = finish({ color: "#d8ccb2", grain: 0.04 });
  hb.add(tile, new THREE.CircleGeometry(IN, 64).rotateX(-Math.PI / 2), X, 0.03, Z);
  // the planting: an outer ring of beds, four quarter beds, a round pool in the middle with a jet
  const beds: Inst[] = [];
  for (let q = 0; q < 4; q++) {
    const a0 = (q / 4) * Math.PI * 2 + Math.PI / 4;
    const shape = new THREE.Shape();
    const r0 = 8.5, r1 = IN - 5.5, half = Math.PI / 4 - 0.12;
    shape.absarc(0, 0, r1, a0 - half, a0 + half, false);
    shape.absarc(0, 0, r0, a0 + half, a0 - half, true);
    sb.add(earth, new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false, curveSegments: 18 }).rotateX(-Math.PI / 2), X, 0, Z);
    for (let k = 0; k < 6; k++) { const a = a0 + (k - 2.5) * 0.22, r = r0 + 2.5 + rnd() * (r1 - r0 - 5); beds.push({ x: X + Math.cos(a) * r, z: Z - Math.sin(a) * r, a: rnd() * 6, k: 0, color: 0, y: 0.5 }); }
  }
  for (let k = 0; k < 24; k++) { // the outer ring, against the drum wall, broken at the doors
    const a = (k / 24) * Math.PI * 2;
    if (Math.abs(Math.cos(a)) < 0.3) continue;
    beds.push({ x: X + Math.cos(a) * (IN - 2.2), z: Z + Math.sin(a) * (IN - 2.2), a: -a, k: 0, color: 0, y: 0 });
  }
  const bedGeo = new THREE.CylinderGeometry(1, 1.08, 0.45, 18).scale(2.2, 1, 1.4).translate(0, 0.22, 0);
  group.add(instanced(bedGeo, bedMaterial(), beds, { tile: 300, far: 160 }));
  sb.cyl(rim, X, 0, Z, 5.6, 5.8, 0.6, 40);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(5.1, 40).rotateX(-Math.PI / 2), waterMaterial(0.05, "#3e5a52"));
  pool.position.set(X, 0.62, Z); pool.userData.noSolid = true;
  group.add(pool);
  hb.cyl(rim, X, 0.6, Z, 0.5, 0.9, 1.4, 16);
  hb.cyl(rim, X, 2.0, Z, 1.6, 0.3, 0.4, 20);
  // palms in the quarter beds, tall enough to fill the dome
  const kinds: PalmKind[] = ["canary", "date", "fan"];
  const palms = new Map<string, THREE.Matrix4[]>();
  for (let q = 0; q < 4; q++) for (let k = 0; k < 4; k++) {
    const a = (q / 4) * Math.PI * 2 + Math.PI / 4 + (k - 1.5) * 0.3, r = 10.5 + (k % 2) * 5 + rnd() * 2;
    const key = pick(kinds) + (k % 2);
    const s = 1.1 + rnd() * 0.5, m = new THREE.Matrix4().compose(new THREE.Vector3(X + Math.cos(a) * r, 0.5, Z - Math.sin(a) * r), new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.12, rnd() * 6.28, (rnd() - 0.5) * 0.12)), new THREE.Vector3(s, s, s));
    if (!palms.has(key)) palms.set(key, []);
    palms.get(key)!.push(m);
  }
  palms.forEach((mats, key) => {
    for (const src of palmGeometry(key.slice(0, -1) as PalmKind, Number(key.slice(-1)))) {
      const im = new THREE.InstancedMesh(src.geometry, src.material, mats.length);
      mats.forEach((mm, i) => im.setMatrixAt(i, mm));
      im.castShadow = true; im.receiveShadow = true; im.userData.noSolid = true; im.computeBoundingSphere();
      group.add(im);
    }
  });
  // tree ferns and broadleaf shrubs between the palms
  const fern = leafyTree({ h: 4.2, r: 2.2, green: "#4f7a3a", seed: 31, detail: 1, lobes: 6 });
  const ferns: { x: number; z: number; a: number; s: [number, number, number] }[] = [];
  for (let i = 0; i < 28; i++) {
    const a = rnd() * Math.PI * 2, r = 9 + rnd() * (IN - 16);
    if (Math.abs(Math.cos(a)) < 0.16) continue; // keep the cross paths clear
    const s = 0.7 + rnd() * 0.6;
    ferns.push({ x: X + Math.cos(a) * r, z: Z + Math.sin(a) * r, a: rnd() * 6.28, s: [s, s, s] });
  }
  const leaf = leafMaterial(), bark = leafMaterial("bark");
  for (const [geo, mat] of [[fern.crown, leaf], [fern.trunk, bark]] as const) {
    const im = new THREE.InstancedMesh(geo, mat, ferns.length), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    ferns.forEach((f, i) => im.setMatrixAt(i, M4.compose(new THREE.Vector3(f.x, 0.5, f.z), Q.setFromAxisAngle(up, f.a), new THREE.Vector3(...f.s))));
    im.castShadow = true; im.userData.noSolid = true; im.computeBoundingSphere();
    group.add(im);
  }
  // the glass, seen from inside: a faint green shell under the ribs
  const shell = new THREE.Mesh(new THREE.SphereGeometry(R - 0.3, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, (world.horticulture.domeH - 22.4 - 6.4) / R, 1),
    new THREE.MeshStandardMaterial({ color: "#cfe3d2", transparent: true, opacity: 0.22, side: THREE.BackSide, roughness: 0.1, depthWrite: false }));
  shell.position.set(X, 22.4, Z); shell.userData.noSolid = true;
  group.add(shell);
  // visitors on the round walk and the cross paths, some at the pool rim
  const pm = peopleMaterial(false), people: Inst[] = [];
  for (let i = 0; i < 70; i++) {
    const t = rnd();
    let x: number, z: number, a: number;
    if (t < 0.45) { const ang = rnd() * 6.28, r = IN - 4.6 + (rnd() - 0.5) * 1.6; x = X + Math.cos(ang) * r; z = Z + Math.sin(ang) * r; a = rnd() * 6.28; }
    else if (t < 0.75) { const along = (rnd() - 0.5) * 2 * (IN - 3); x = X + (rnd() - 0.5) * 3; z = Z + along; if (Math.abs(along) < 7) continue; a = rnd() < 0.5 ? 0 : Math.PI; }
    else { const ang = rnd() * 6.28; x = X + Math.cos(ang) * 6.6; z = Z + Math.sin(ang) * 6.6; a = Math.atan2(X - x, Z - z); }
    const k = rnd() < 0.08 ? 2 : rnd() < 0.55 ? 1 : 0;
    people.push({ x, z, a, k, color: new THREE.Color(k === 2 ? pick(KIDS) : pick(k ? WOMEN : MEN)).getHex() });
  }
  const kindsP = [man(false, "#e3cf8c"), woman(false, "#f2ede2"), child()];
  [0, 1, 2].forEach((k) => group.add(instanced(kindsP[k], pm, people.filter((p) => p.k === k), { tile: 400, far: 140 })));
  for (const m of hb.meshes({ cast: false, receive: true })) { m.userData.noSolid = true; group.add(m); }
  for (const m of sb.meshes({ cast: true, receive: true })) solid.add(m);
  group.add(solid);
  tagEra(group, "1915");
  STATS.conservatory = { palms: [...palms.values()].reduce((s, l) => s + l.length, 0), people: people.length };
  return (built = { group, solid });
}

const circle = Array.from({ length: 32 }, (_, k) => [X + Math.cos((k / 32) * Math.PI * 2) * HORT_DRUM, Z + Math.sin((k / 32) * Math.PI * 2) * HORT_DRUM]);
addRoofPoly("1915", circle, 21, world.horticulture.domeH);
registerSolid("1915", () => build().solid);

export default function Conservatory() {
  const parts = useMemo(() => build(), []);
  useFrame(({ camera }) => {
    const c = camera.position;
    build().group.visible = c.y < 40 && Math.hypot(c.x - X, c.z - Z) - HORT_DRUM < 120;
  });
  return <primitive object={parts.group} />;
}
