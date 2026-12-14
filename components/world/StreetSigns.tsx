"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { tagEra } from "@/lib/era";
import { finish } from "@/lib/materials";
import { addSolidCircles } from "@/lib/solid";
import data from "@/lib/streetnames.json";

// 2026 street name signs: san francisco's green blades with white letters on a pole at the curb, one every
// ~180 m of each named street (lib/streetnames.json, from overture road names). one atlas, one draw call
const S = data.s as [string, number, number, number][];
const NAMES = [...new Set(S.map((s) => s[0]))];
const ROW = 96;
function atlas() {
  const c = document.createElement("canvas"); c.width = 1024; c.height = ROW * NAMES.length;
  const g = c.getContext("2d")!;
  NAMES.forEach((n, i) => {
    const y = i * ROW;
    g.fillStyle = "#1e6b45"; g.fillRect(0, y, 1024, ROW);
    g.strokeStyle = "#f4f4ee"; g.lineWidth = 4; g.strokeRect(6, y + 6, 1012, ROW - 12);
    g.fillStyle = "#f8f8f2"; g.font = "600 58px Helvetica, Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    // "Chestnut Street" -> "CHESTNUT ST" like the real blades
    const short = n.replace(/ Street$/, " St").replace(/ Avenue$/, " Av").replace(/ Boulevard$/, " Blvd").replace(/ Road$/, " Rd").toUpperCase();
    g.fillText(short, 512, y + ROW / 2 + 2);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const OFF = 11; // from the centerline out past the curb (marina blvd is wide)

let built: THREE.Group | null = null;
function build() {
  if (built) return built;
  const blades: THREE.BufferGeometry[] = [], poles: THREE.BufferGeometry[] = [];
  for (const [name, x, z, h] of S) {
    const i = NAMES.indexOf(name), nx = Math.cos(h), nz = -Math.sin(h); // right of the street
    const px = x + nx * OFF, pz = z + nz * OFF;
    poles.push(new THREE.CylinderGeometry(0.05, 0.06, 3.4, 6).translate(px, 1.7, pz));
    // two-sided blade along the street
    for (const back of [0, 1]) {
      const g = new THREE.PlaneGeometry(2.2, 0.21);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / NAMES.length);
      g.rotateY(h + Math.PI / 2 + back * Math.PI).translate(px + nx * 0.004 * (back ? -1 : 1), 3.25, pz + nz * 0.004 * (back ? -1 : 1));
      blades.push(g);
    }
  }
  const group = new THREE.Group();
  const bm = new THREE.Mesh(mergeGeometries(blades)!, new THREE.MeshStandardMaterial({ map: atlas(), roughness: 0.6 }));
  const pm = new THREE.Mesh(mergeGeometries(poles)!, finish({ color: "#5d6264", roughness: 0.5, metalness: 0.4 }));
  bm.userData.noSolid = true; pm.userData.noSolid = true; pm.castShadow = true;
  group.add(bm, pm);
  tagEra(group, "2026");
  return (built = group);
}
addSolidCircles("2026", S.map(([, x, z, h]) => [x + Math.cos(h) * OFF, z - Math.sin(h) * OFF, 0.15] as [number, number, number]), 3);

export default function StreetSigns() {
  const g = useMemo(() => build(), []);
  return <primitive object={g} />;
}
