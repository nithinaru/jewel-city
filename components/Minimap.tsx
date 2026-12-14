"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { G, hooks, useGame, type Era } from "@/lib/game";
import { landmarksFor } from "@/lib/cards";
import { findSpot, spotNear } from "@/lib/spots";
import { grid, onGridsBuilt, SHORE } from "@/lib/solid";
import { unlockPointer } from "@/lib/input";
import { paintLayout, LAYOUT_RECT } from "./world/Gardens";
import marina from "@/lib/marina.json";
import roads from "@/lib/roads.json";
import world from "@/lib/world.json";
import styles from "./map.module.css";

// the map is painted once per era into a 1 px per meter canvas; the minimap draws a rotated window of it
const MAP = { x0: -920, z0: -640, w: 1760, h: 1440 };
const COL = {
  land: "#2e2a23", water: "#1b2b36", shore: "#3c4a52", lawn: "#3d4a2c", sand: "#5e4a35", asph: "#3a3732", pave: "#4a4438",
  fair: "#e3d4b0", house: "#b7ab98", street: "#77726a", major: "#9a9284", green: "#40512f",
};

function paint(era: Era) {
  const c = document.createElement("canvas"); c.width = MAP.w; c.height = MAP.h;
  const g = c.getContext("2d")!;
  g.fillStyle = COL.land; g.fillRect(0, 0, MAP.w, MAP.h);
  const X = (x: number) => x - MAP.x0, Z = (z: number) => z - MAP.z0;
  if (era === "1915") {
    // the garden + avenue layout the ground shader uses, in map colors
    const lay = paintLayout(1, { LAWN: COL.lawn, SAND: COL.sand, ASPH: COL.asph, PAVE: COL.pave, BASE: COL.land }, false) as HTMLCanvasElement;
    g.drawImage(lay, X(LAYOUT_RECT.x0), Z(LAYOUT_RECT.z0));
  } else {
    // marina green along the water, the fine arts lawns
    g.fillStyle = COL.green;
    g.fillRect(X(-900), Z(SHORE), 1800, 120);
    const [rx, rz] = world.fineArts.rotunda;
    g.beginPath(); g.arc(X(rx), Z(rz), 170, 0, Math.PI * 2); g.fill();
    // real streets, wide to narrow
    const R = (roads as unknown as { r: number[][] }).r;
    const W = [15, 12, 10, 5];
    for (const pass of [3, 2, 1, 0]) {
      g.strokeStyle = pass === 0 ? COL.major : COL.street; g.lineCap = "round"; g.lineJoin = "round";
      for (const r of R) {
        if (r[0] !== pass) continue;
        g.lineWidth = W[pass];
        g.beginPath();
        for (let i = 1; i < r.length; i += 2) (i === 1 ? g.moveTo : g.lineTo).call(g, X(r[i]), Z(r[i + 1]));
        g.stroke();
      }
    }
    g.fillStyle = COL.house;
    for (const [, ...xy] of (marina as unknown as { b: number[][] }).b) {
      g.beginPath();
      for (let i = 0; i < xy.length; i += 2) (i === 0 ? g.moveTo : g.lineTo).call(g, X(xy[i]), Z(xy[i + 1]));
      g.closePath(); g.fill();
    }
  }
  // buildings straight from the collision grid (so the map matches what's solid), skipping trees + low walls
  const gr = grid(era), img = g.getImageData(0, 0, MAP.w, MAP.h), d = img.data;
  const fair = new THREE.Color(era === "1915" ? COL.fair : COL.house);
  const fr = fair.r * 255, fg = fair.g * 255, fb = fair.b * 255;
  for (let j = 0; j < gr.nz; j += 2) for (let i = 0; i < gr.nx; i += 2) {
    const k = j * gr.nx + i;
    if (!(gr.wall[k] || !gr.reach[k]) || gr.hgt[k] < (era === "1915" ? 7 : 6)) continue;
    const px = Math.floor(gr.x0 + i * 0.5 - MAP.x0), pz = Math.floor(gr.z0 + j * 0.5 - MAP.z0);
    if (px < 0 || pz < 0 || px >= MAP.w || pz >= MAP.h) continue;
    const o = (pz * MAP.w + px) * 4;
    d[o] = fr; d[o + 1] = fg; d[o + 2] = fb;
  }
  g.putImageData(img, 0, 0);
  // the bay
  g.fillStyle = COL.water; g.fillRect(0, 0, MAP.w, Z(SHORE));
  g.fillStyle = COL.shore; g.fillRect(0, Z(SHORE) - 2, MAP.w, 2);
  return c;
}

const cache: Partial<Record<Era, HTMLCanvasElement>> = {};
// painted without buildings until the grids exist, then repainted once they do
const mapFor = (era: Era) => (cache[era] ??= paint(era));
onGridsBuilt(() => { delete cache["1915"]; delete cache["2026"]; });

// a little gold pin per landmark (doesn't rotate)
function pin(g: CanvasRenderingContext2D, x: number, y: number, s: number) {
  g.save(); g.translate(x, y);
  g.fillStyle = "#e8b85a"; g.strokeStyle = "rgba(20,14,8,0.85)"; g.lineWidth = 1.5 * s;
  g.beginPath(); g.moveTo(0, -5 * s); g.lineTo(4 * s, 0); g.lineTo(0, 5 * s); g.lineTo(-4 * s, 0); g.closePath(); g.fill(); g.stroke();
  g.restore();
}
function arrow(g: CanvasRenderingContext2D, x: number, y: number, a: number, s: number) {
  g.save(); g.translate(x, y); g.rotate(a);
  g.fillStyle = "#fff6e6"; g.strokeStyle = "rgba(15,10,5,0.9)"; g.lineWidth = 1.6 * s;
  g.beginPath(); g.moveTo(0, -8 * s); g.lineTo(6 * s, 6 * s); g.lineTo(0, 3 * s); g.lineTo(-6 * s, 6 * s); g.closePath(); g.fill(); g.stroke();
  g.restore();
}

export function travelTo(id: string) {
  let at = findSpot(id);
  if (!at) { const m = landmarksFor(G.era).find((l) => l.id === id); if (m) at = spotNear(m.x, m.z, G.yaw); }
  if (at) hooks.teleport?.(at.x, at.z, at.yaw);
}
// click anywhere on the full map: go to the nearest clear ground there
export function travelToPoint(x: number, z: number) {
  const at = spotNear(x, z, G.yaw);
  if (at) hooks.teleport?.(at.x, at.z, at.yaw);
  return !!at;
}

// the hud's [M] Map button opens it from outside
let openFull: (() => void) | null = null;
export const openMap = () => openFull?.();

export default function Minimap() {
  const era = useGame((g) => g.era);
  const [full, setFull] = useState(false);
  const ref = useRef<HTMLCanvasElement>(null);
  const marks = useMemo(() => landmarksFor(era), [era]);

  // M toggles the big map; Esc closes it
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.target instanceof HTMLInputElement) return;
      if (e.code === "KeyM") setFull((f) => { if (!f) unlockPointer(); return !f; });
      if (e.code === "Escape") setFull(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => { (window as unknown as { __jcMap?: boolean }).__jcMap = full; }, [full]);
  useEffect(() => { openFull = () => { unlockPointer(); setFull(true); }; return () => { openFull = null; }; }, []);

  // the minimap: round, heading up, zooms out when you fly
  useEffect(() => {
    let raf = 0, zoom = 0.6;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const c = ref.current; if (!c) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1), size = c.clientWidth;
      if (c.width !== Math.round(size * dpr)) { c.width = c.height = Math.round(size * dpr); }
      const g = c.getContext("2d")!, R = c.width / 2;
      const want = G.mode === "glide" ? THREE.MathUtils.clamp(0.6 - G.player.y / 500, 0.22, 0.6) : 0.6;
      zoom += (want - zoom) * 0.05;
      const s = zoom * dpr * (size / 180);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      g.save();
      g.beginPath(); g.arc(R, R, R - 1, 0, Math.PI * 2); g.clip();
      g.fillStyle = COL.land; g.fillRect(0, 0, c.width, c.height);
      g.translate(R, R); g.rotate(G.yaw); g.scale(s, s); g.translate(-G.player.x, -G.player.z);
      g.drawImage(mapFor(G.era), MAP.x0, MAP.z0);
      g.restore();
      // pins: rotate the position, not the icon; clamp to the rim when they're off the map
      const cs = Math.cos(G.yaw), sn = Math.sin(G.yaw);
      for (const m of landmarksFor(G.era)) {
        const dx = (m.x - G.player.x) * s, dz = (m.z - G.player.z) * s;
        let x = dx * cs - dz * sn, y = dx * sn + dz * cs;
        const r = Math.hypot(x, y), lim = R - 9 * dpr;
        if (r > lim) { x *= lim / r; y *= lim / r; }
        pin(g, R + x, R + y, dpr * (r > lim ? 0.8 : 1));
      }
      // north on the rim
      const nx = -sn * (R - 9 * dpr), ny = -cs * (R - 9 * dpr);
      g.fillStyle = "rgba(255,246,230,0.9)"; g.font = `${600} ${10 * dpr}px -apple-system, system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("N", R + nx, R + ny);
      arrow(g, R, R, 0, dpr);
      g.strokeStyle = "rgba(250,244,234,0.35)"; g.lineWidth = 1.5 * dpr;
      g.beginPath(); g.arc(R, R, R - 1, 0, Math.PI * 2); g.stroke();
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <>
      <button className={styles.mini} onClick={() => { unlockPointer(); setFull(true); }} aria-label="Open map (M)" title="Map (M)" data-testid="minimap">
        <canvas ref={ref} className={styles.miniCanvas} />
        <span className={styles.miniKey} aria-hidden="true">M</span>
      </button>
      {full && <FullMap era={era} marks={marks} onClose={() => setFull(false)} />}
    </>
  );
}

function FullMap({ era, marks, onClose }: { era: Era; marks: ReturnType<typeof landmarksFor>; onClose: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0, s: 1, ox: 0, oz: 0 });
  useEffect(() => {
    const c = ref.current!;
    let raf = 0;
    const fit = () => {
      const w = c.clientWidth, h = c.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
      // frame the fair (and the district) rather than the whole canvas
      const vx0 = -780, vx1 = 700, vz0 = -520, vz1 = 330;
      const s = Math.min(w / (vx1 - vx0), h / (vz1 - vz0));
      const ox = w / 2 - ((vx0 + vx1) / 2) * s, oz = h / 2 - ((vz0 + vz1) / 2) * s;
      setBox({ w, h, s, ox, oz });
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      return { s, ox, oz, dpr };
    };
    let f = fit();
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const g = c.getContext("2d")!;
      g.setTransform(f.dpr, 0, 0, f.dpr, 0, 0);
      g.fillStyle = COL.water; g.fillRect(0, 0, c.width, c.height);
      g.save(); g.translate(f.ox, f.oz); g.scale(f.s, f.s);
      g.drawImage(mapFor(era), MAP.x0, MAP.z0);
      g.restore();
      arrow(g, f.ox + G.player.x * f.s, f.oz + G.player.z * f.s, -G.yaw, 1.3);
    };
    draw();
    const onResize = () => { f = fit(); };
    window.addEventListener("resize", onResize);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", onResize); };
  }, [era]);
  return (
    <div className={styles.full} role="dialog" aria-label="Map" data-testid="full-map"
      onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); travelToPoint((e.clientX - r.left - box.ox) / box.s, (e.clientY - r.top - box.oz) / box.s); onClose(); }}>
      <canvas ref={ref} className={styles.fullCanvas} />
      {box.w > 0 && marks.map((m) => (
        <button key={m.id} className={styles.pin} style={{ left: box.ox + m.x * box.s, top: box.oz + m.z * box.s }}
          onClick={(e) => { e.stopPropagation(); travelTo(m.id); onClose(); }} aria-label={`Travel to ${m.name}`} data-testid={`travel-${m.id}`}>
          <span className={styles.pinDot} aria-hidden="true" />
          <span className={styles.pinName}>{m.name}</span>
        </button>
      ))}
      <div className={styles.fullTitle}>{era === "1915" ? "Panama-Pacific International Exposition, 1915" : "Marina District, 2026"}<span>Click anywhere to go there · M or Esc to close</span></div>
    </div>
  );
}
