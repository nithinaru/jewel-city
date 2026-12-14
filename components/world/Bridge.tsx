"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { Builder } from "@/lib/builder";
import { finish } from "@/lib/materials";
import { tagEra } from "@/lib/era";
import world from "@/lib/world.json";

// the golden gate bridge (opened 1937, so 2026 only), ~3 km off. tower bases from build-world.mjs.
// sizes are the bridge's published ones: 227 m towers, 1,280 m main span, deck ~67 m over the water,
// 343 m side spans. it's mostly a silhouette through the haze, so it's chunky on purpose
const TOWER = 227, DECK = 67, SIDE = 343, DECK_W = 27;
const ORANGE = "#c0402e"; // international orange

function build() {
  const b = new Builder();
  // a little self-glow: seen into the low sun it would go grey-brown, and the paint is what you recognise
  const steel = finish({ color: ORANGE, roughness: 0.6, grain: 0.05, flood: 0.4, emissive: ORANGE, emissiveIntensity: 0.16 });
  const dark = finish({ color: "#5c2a22", roughness: 0.8, grain: 0.04 });
  const lights = new THREE.MeshStandardMaterial({ color: "#2a2018", emissive: "#ffbf6a", emissiveIntensity: 0 });
  lights.userData.jcSolo = true;
  bridgeLights.push(lights);
  const [sx, sz] = world.bridge.south, [nx, nz] = world.bridge.north;
  const span = Math.hypot(nx - sx, nz - sz);
  const ux = (nx - sx) / span, uz = (nz - sz) / span; // along the bridge
  const ry = Math.atan2(-ux, -uz); // local -z runs south → north
  const at = (s: number, side: number) => [sx + ux * s + uz * side, sz + uz * s - ux * side] as const;
  const box = (m: THREE.Material, s: number, side: number, y: number, w: number, h: number, d: number) => {
    const [x, z] = at(s, side);
    const g = new THREE.BoxGeometry(w, h, d); g.rotateY(ry); g.translate(x, y, z);
    b.add(m, g, 0, 0, 0);
  };
  // towers: two tapering legs + the stepped portal struts
  for (const s of [0, span]) {
    for (const side of [-1, 1]) {
      const steps = 4;
      for (let k = 0; k < steps; k++) {
        const y0 = (TOWER / steps) * k, h = TOWER / steps, w = 11 - k * 1.4;
        box(steel, s, side * (DECK_W / 2 + 2), y0 + h / 2, w, h, w * 1.25);
      }
    }
    for (const y of [DECK + 6, 120, 165, 200, TOWER - 4]) box(steel, s, 0, y, DECK_W + 6, y === TOWER - 4 ? 8 : 6, 6);
    box(dark, s, 0, 6, DECK_W + 16, 12, 30); // pier
  }
  // deck: main span + side spans to the anchorages
  const len = span + SIDE * 2;
  box(steel, span / 2, 0, DECK, DECK_W, 7.6, len);
  box(lights, span / 2, DECK_W / 2 + 0.2, DECK + 2.5, 0.6, 1.2, len);
  box(lights, span / 2, -DECK_W / 2 - 0.2, DECK + 2.5, 0.6, 1.2, len);
  // main cables: a parabola between the towers, straight back down to the anchorages
  for (const side of [-1, 1]) {
    const off = side * (DECK_W / 2 + 2), pts: THREE.Vector3[] = [];
    const push = (s: number, y: number) => { const [x, z] = at(s, off); pts.push(new THREE.Vector3(x, y, z)); };
    push(-SIDE, DECK + 4);
    for (let k = 0; k <= 24; k++) { const t = k / 24; push(span * t, DECK + 5 + (TOWER - 2 - DECK - 5) * Math.pow(2 * t - 1, 2)); }
    push(span + SIDE, DECK + 4);
    const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.1);
    b.add(steel, new THREE.TubeGeometry(curve, 120, 2.2, 6), 0, 0, 0);
    // suspenders, every 50 m: too thin to see one by one, together they read as the bridge's lace
    for (let s = 25; s < span; s += 50) {
      const t = s / span, top = DECK + 5 + (TOWER - 2 - DECK - 5) * Math.pow(2 * t - 1, 2);
      box(steel, s, off, (DECK + top) / 2, 0.9, top - DECK, 0.9);
    }
  }
  return b.group();
}

// lit deck lights at night; Scene sets their glow per look
export const bridgeLights: THREE.MeshStandardMaterial[] = [];

export default function Bridge() {
  const group = useMemo(() => {
    const g = tagEra(build(), "2026");
    g.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
    return g;
  }, []);
  return <primitive object={group} />;
}
