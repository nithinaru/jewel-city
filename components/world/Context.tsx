"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { MAT } from "@/lib/materials";
import world from "@/lib/world.json";

// marin headlands, alcatraz, angel island etc. as soft low-poly silhouettes. the haze does the rest.
function hill(r: number, h: number, seed: number) {
  const g = new THREE.CircleGeometry(1, 64, 0, Math.PI * 2);
  // turn the disc into a dome-ish landform with ridges
  const geo = new THREE.SphereGeometry(1, 72, 18, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const ridge = 1 + 0.18 * Math.sin(a * 3 + seed) + 0.1 * Math.sin(a * 7 + seed * 2.3) + 0.05 * Math.sin(a * 17 + seed);
    const k = Math.pow(y, 0.8);
    p.setXYZ(i, x * ridge * r, k * h * (0.85 + 0.15 * Math.sin(a * 2 + seed)), z * ridge * r);
  }
  geo.computeVertexNormals();
  g.dispose();
  return geo;
}

export default function Context() {
  const group = useMemo(() => {
    const grp = new THREE.Group();
    const mat = MAT.hill();
    world.context.forEach((c, i) => {
      const m = new THREE.Mesh(hill(c.r, c.h, i * 1.7 + 0.5), mat);
      m.position.set(c.pos[0], -2, c.pos[1]);
      m.receiveShadow = false; m.castShadow = false;
      grp.add(m);
    });
    // the bay: dark water past the marina, lit by the sky
    const water = new THREE.Mesh(new THREE.PlaneGeometry(40000, 20000), new THREE.MeshStandardMaterial({ color: "#4a5f6e", roughness: 0.12, metalness: 0.6 }));
    water.rotation.x = -Math.PI / 2; water.position.set(0, -0.6, -440 - 10000);
    grp.add(water);
    return grp;
  }, []);
  return <primitive object={group} />;
}
