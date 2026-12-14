"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect } from "react";
import * as THREE from "three";
import { filmCharacter } from "@/lib/film";
import { STATS } from "@/lib/stats";
import { SUN } from "@/lib/look";
import { G, hooks, set, useGame } from "@/lib/game";
import { nearestCard } from "@/lib/cards";
import { BORDER, distance, inside, nearestSafe, resolve, roofAt, solidAt, topAt } from "@/lib/colliders";
import { bindInput, input } from "@/lib/input";
import { getWalker, lanternGlow } from "./character";

export const CAM = { dist: 5.2, flyDist: 8, height: 1.55, fov: 58, radius: 0.35 };
// brisk: spawn → the fountain in a few seconds, sprint across the gardens in ~20 s
export const MOVE = { walk: 4.6, run: 9.5, radius: 0.35, jump: 7.2, gravity: 22 };
const TICK = 1 / 20; // the glide runs on minecraft's 20 Hz elytra math
const GLIDE_SCALE = 1.25; // meters per elytra "block": the fair is big
const CEILING = 420;

// controller state that isn't part of the shared game state
const S = {
  vel: new THREE.Vector2(), // walking, m/s
  vy: 0,
  gv: new THREE.Vector3(), // glide velocity, blocks per tick
  prev: new THREE.Vector3(), // last glide tick's position (rendered position lerps prev → G.player)
  acc: 0,
  boost: 0, // seconds of take-off rocket left
  calm: 0, // seconds after take-off before auto-level is allowed to touch your pitch
  heading: G.yaw, // where the walker faces (the camera can look elsewhere)
  target: new THREE.Vector3(), // smoothed camera target
  camDist: CAM.dist,
  snap: true,
  lastSpace: -10,
  rescue: null as null | { fx: number; fz: number; tx: number; tz: number; t: number },
  roll: 0, // bank angle (walker + a bit of camera), from how fast you're turning
  yawRate: 0,
  lastYaw: G.yaw,
  lastLook: -10, // when the mouse / touch last moved the view
  land: 0, // landing dip, decays
};
// how the glide flies on top of the elytra math: keyboard steering, bank, auto-level, chase camera
export const FLY = { turn: 1.25, pitchRate: 0.85, level: -0.12, levelAfter: 2, bank: 0.42, maxBank: 0.75 };

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const tmp = new THREE.Vector3(), render = new THREE.Vector3();

// soft border: past r0 you slow down and your heading bends sideways and back in. never a dead stop
function border(x: number, z: number) {
  const dx = x - BORDER.x, dz = z - BORDER.z, r = Math.hypot(dx, dz) || 1;
  return { u: THREE.MathUtils.clamp((r - BORDER.r0) / (BORDER.r1 - BORDER.r0), 0, 1), nx: dx / r, nz: dz / r };
}
function bend(wx: number, wz: number, b: ReturnType<typeof border>) {
  if (b.u <= 0) return [wx, wz];
  const out = wx * b.nx + wz * b.nz;
  if (out <= 0) return [wx, wz];
  const tx = -b.nz, tz = b.nx, side = wx * tx + wz * tz >= 0 ? 1 : -1, keep = (1 - b.u) * (1 - b.u);
  return [wx - b.nx * out * (1 - keep) + tx * side * out * b.u * 0.9, wz - b.nz * out * (1 - keep) + tz * side * out * b.u * 0.9];
}
function clampBorder(x: number, z: number, b: ReturnType<typeof border>, t: number): [number, number] {
  if (b.u <= 0) return [x, z];
  x -= b.nx * (0.3 + 2.4 * b.u) * t; z -= b.nz * (0.3 + 2.4 * b.u) * t;
  const r = Math.hypot(x - BORDER.x, z - BORDER.z), lim = BORDER.r1 - 2;
  if (r > lim) { x = BORDER.x + ((x - BORDER.x) * lim) / r; z = BORDER.z + ((z - BORDER.z) * lim) / r; }
  return [x, z];
}

let view: number[] | null = null;
let filmLast = 0;

export function takeOff() {
  if (G.mode === "glide") return;
  const p = G.pitch;
  const lx = -Math.sin(G.yaw) * Math.cos(p), lz = -Math.cos(G.yaw) * Math.cos(p);
  S.gv.set(S.vel.x * TICK / GLIDE_SCALE + lx * 0.3, G.mode === "walk" ? 1.1 : Math.max(0.4, S.vy * TICK / GLIDE_SCALE), S.vel.y * TICK / GLIDE_SCALE + lz * 0.3);
  S.boost = G.mode === "walk" ? 1.5 : 0.6; S.calm = 3;
  S.prev.copy(G.player); S.acc = 0;
  set("mode", "glide");
}
export function stopGlide() {
  if (G.mode !== "glide") return;
  S.vel.set(S.gv.x, S.gv.z).multiplyScalar(GLIDE_SCALE / TICK);
  S.vy = S.gv.y * GLIDE_SCALE / TICK;
  G.player.copy(render);
  set("mode", "air");
}

// one minecraft elytra tick (LivingEntity.travel, fall-flying branch), plus a rocket for take-off / shift
function glideTick(boosting: boolean) {
  const p = THREE.MathUtils.clamp(G.pitch, -1.45, 1.45);
  const v = S.gv;
  const lx = -Math.sin(G.yaw) * Math.cos(p), lz = -Math.cos(G.yaw) * Math.cos(p);
  const mcPitch = -p; // minecraft's pitch is positive looking down
  const hLook = Math.cos(p), hVel = Math.hypot(v.x, v.z);
  const cp = Math.cos(mcPitch) ** 2;
  v.y += 0.08 * (-1 + cp * 0.75);
  if (v.y < 0 && hLook > 0) { const d = v.y * -0.1 * cp; v.x += (lx * d) / hLook; v.y += d; v.z += (lz * d) / hLook; }
  if (mcPitch < 0 && hLook > 0) { const d = hVel * -Math.sin(mcPitch) * 0.04; v.x += (-lx * d) / hLook; v.y += d * 3.2; v.z += (-lz * d) / hLook; }
  if (hLook > 0) { v.x += ((lx / hLook) * hVel - v.x) * 0.1; v.z += ((lz / hLook) * hVel - v.z) * 0.1; }
  v.x *= 0.99; v.y *= 0.98; v.z *= 0.99;
  if (boosting) {
    // take-off rocket aims up at least 35°; shift is a gentler push wherever you look
    const rocket = S.boost > 0, up = rocket ? Math.max(p, 0.6) : p;
    const bx = -Math.sin(G.yaw) * Math.cos(up), by = Math.sin(up), bz = -Math.cos(G.yaw) * Math.cos(up);
    const k = rocket ? 0.22 : 0.06, top = rocket ? 1.4 : 1.25;
    v.x += bx * 0.03 + (bx * top - v.x) * k; v.y += by * 0.03 + (by * top - v.y) * k; v.z += bz * 0.03 + (bz * top - v.z) * k;
  }
}

// a warm lantern light that follows you (readable at night, nothing by day) + a soft rim from behind.
// module singletons: three objects we mutate every frame don't belong in react state
let L: { walker: ReturnType<typeof getWalker>; lantern: THREE.PointLight; rim: THREE.PointLight; blob: THREE.Mesh } | null = null;
const lights = () => (L ??= { walker: getWalker(), lantern: new THREE.PointLight("#ffcf96", 0, 12, 1.5), rim: new THREE.PointLight("#ffd7a8", 0, 6, 2), blob: contactShadow() });

// the walker's shadow: a soft ellipse on whatever's below, stretched away from the sun. the big sun shadow map
// only redraws when the world changes (Scene.tsx), so the one moving thing gets this instead
function contactShadow() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!, grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(0,0,0,1)"); grd.addColorStop(0.5, "rgba(0,0,0,0.6)"); grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.5, color: "#1a1208" }));
  m.renderOrder = 1; m.frustumCulled = false;
  return m;
}
function placeShadow(blob: THREE.Mesh, x: number, y: number, z: number, visible: boolean) {
  const ground = Math.max(0, topAt(x, z)), h = Math.max(0, y - ground);
  const elev = Math.max(0.12, Math.asin(Math.min(1, Math.max(-1, SUN.dir.y))));
  const len = Math.min(3.2, 0.7 / Math.tan(elev)) + 0.7;
  const sx = -SUN.dir.x, sz = -SUN.dir.z, sl = Math.hypot(sx, sz) || 1;
  blob.visible = visible && SUN.intensity > 0.05 && h < 25;
  blob.position.set(x + (sx / sl) * (len / 2 - 0.35) , ground + 0.04, z + (sz / sl) * (len / 2 - 0.35));
  blob.rotation.y = Math.atan2(sx, sz);
  blob.scale.set(0.8 + h * 0.03, 1, len + h * 0.03);
  (blob.material as THREE.MeshBasicMaterial).opacity = 0.5 * Math.min(1, SUN.intensity) * (1 - h / 25);
}

export default function Player() {
  const started = useGame((g) => g.started);
  const { camera, size, gl, scene } = useThree();

  useEffect(() => bindInput(gl.domElement), [gl]);
  useEffect(() => {
    const { walker, lantern, rim, blob } = lights();
    scene.add(walker.root, lantern, rim, blob);
    return () => { scene.remove(walker.root, lantern, rim, blob); };
  }, [scene]);

  useEffect(() => {
    const v = new THREE.Vector3();
    hooks.project = (x, y, z) => {
      v.set(x, y, z).project(camera);
      return { x: (v.x * 0.5 + 0.5) * size.width, y: (-v.y * 0.5 + 0.5) * size.height };
    };
    hooks.inside = inside;
    hooks.view = (v) => { view = v; };
    hooks.teleport = (x, z, yaw) => {
      G.player.set(x, 0, z); G.yaw = yaw; S.heading = yaw; S.vel.set(0, 0); S.vy = 0; S.snap = true; S.rescue = null;
      if (G.mode !== "walk") set("mode", "walk");
    };
  }, [camera, size]);

  useFrame((state, dt) => {
    const { walker, lantern, rim } = lights();
    const cam = state.camera as THREE.PerspectiveCamera;
    const t = Math.min(dt, 0.1);
    walker.root.visible = G.character && started;
    if (G.film) { // film mode flies its own camera; the fairgoer follows lib/film.ts
      G.camera.copy(cam.position); lantern.intensity = 0; rim.intensity = 0;
      const c = filmCharacter(G.film.t);
      walker.root.visible = !!c; G.character = !!c;
      // the walk cycle steps with the film clock, so a frame-by-frame capture plays it at the right speed
      const fdt = Math.min(0.1, Math.max(0, G.film.t - filmLast)); filmLast = G.film.t;
      if (c) { walker.root.position.copy(c.pos); walker.root.rotation.order = "YXZ"; walker.root.rotation.set(0, c.yaw, -(c.roll ?? 0)); walker.update(c.pose, c.speed, fdt, c.pitch); }
      placeShadow(lights().blob, c?.pos.x ?? 0, c?.pos.y ?? 0, c?.pos.z ?? 0, !!c);
      return;
    }
    if (!started) { G.camera.copy(cam.position); lantern.intensity = 0; rim.intensity = 0; return; }
    if (view && view[6] !== 1) { // dev: a fixed camera for screenshots + the critic pass
      cam.position.set(view[0], view[1], view[2]); cam.lookAt(view[3], view[4], view[5]);
      if (view[7] && cam.fov !== view[7]) { cam.fov = view[7]; cam.updateProjectionMatrix(); } // match an old photo's lens
      walker.root.visible = false; G.camera.copy(cam.position); return;
    }

    // --- look: mouse (pointer lock) or touch drag
    const flying = G.mode === "glide";
    const sens = 0.0022 * input.sens;
    if (input.look.dx || input.look.dy) S.lastLook = state.clock.elapsedTime;
    G.yaw = wrap(G.yaw - input.look.dx * sens);
    G.pitch = THREE.MathUtils.clamp(G.pitch - input.look.dy * sens, flying ? -1.4 : -0.7, flying ? 1.2 : 0.95);
    input.look.dx = 0; input.look.dy = 0;

    // --- actions
    const k = input.keys, pr = input.pressed;
    if (pr.has("KeyF")) { if (G.mode === "glide") stopGlide(); else takeOff(); }
    if (pr.has("Space")) {
      const now = state.clock.elapsedTime;
      if (G.mode === "walk") { S.vy = MOVE.jump; set("mode", "air"); }
      else if (G.mode === "air" && now - S.lastSpace < 0.5) takeOff(); // jump twice: open the wings
      else if (G.mode === "air") takeOff();
      S.lastSpace = now;
    }
    pr.clear();

    // --- move relative to where the camera looks
    let fwd = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
    let side = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    fwd += input.stick.y; side += input.stick.x;
    const run = input.sprint || k.has("ShiftLeft") || k.has("ShiftRight") || Math.hypot(input.stick.x, input.stick.y) > 0.92;
    const fx = -Math.sin(G.yaw), fz = -Math.cos(G.yaw);
    let wx = fx * fwd - fz * side, wz = fz * fwd + fx * side;
    const wl = Math.hypot(wx, wz);
    if (wl > 1) { wx /= wl; wz /= wl; }
    const b = border(G.player.x, G.player.z);

    let px = G.player.x, pz = G.player.z, py = G.player.y;
    if (G.mode === "glide") {
      // keyboard flying: A/D turn (banking into it), W dives, S climbs. let go of everything and the glide
      // eases back to a shallow, speed-keeping angle instead of nosing over or stalling
      const now = state.clock.elapsedTime;
      G.yaw = wrap(G.yaw - side * FLY.turn * t);
      G.pitch = THREE.MathUtils.clamp(G.pitch - fwd * FLY.pitchRate * t, -1.4, 1.2);
      S.calm = Math.max(0, S.calm - t);
      // auto-level only ever lifts a steep dive back up. it never pulls your view down (that felt like the
      // game grabbing the mouse while you stalled and fell)
      if (fwd === 0 && G.pitch < FLY.level && now - S.lastLook > FLY.levelAfter && S.boost <= 0 && S.calm <= 0) G.pitch += (FLY.level - G.pitch) * (1 - Math.exp(-t * 0.9));
      // fixed 20 Hz ticks, rendered between the last two
      S.acc += t;
      while (S.acc >= TICK) {
        S.acc -= TICK;
        S.prev.copy(G.player);
        glideTick(S.boost > 0 || run);
        S.boost = Math.max(0, S.boost - TICK);
        const [bx, bz] = bend(S.gv.x, S.gv.z, border(G.player.x, G.player.z));
        S.gv.x = bx; S.gv.z = bz;
        let nx = G.player.x + S.gv.x * GLIDE_SCALE, nz = G.player.z + S.gv.z * GLIDE_SCALE, ny = G.player.y + S.gv.y * GLIDE_SCALE;
        if (ny > CEILING) { ny = CEILING; S.gv.y = Math.min(0, S.gv.y); }
        // walls taller than you stop you (you slide along them); roofs below you are a floor you skim over
        const [rx, rz] = resolve(nx, nz, 0.5, ny + 0.5);
        if (Math.hypot(rx - nx, rz - nz) > 1e-3) { S.gv.x *= 0.7; S.gv.z *= 0.7; }
        nx = rx; nz = rz;
        [nx, nz] = clampBorder(nx, nz, border(nx, nz), TICK);
        let floor = topAt(nx, nz);
        const roof = roofAt(nx, nz);
        if (roof) {
          // under the roof (you flew in through a portal): the ceiling stops you. over it: it's a floor
          if (G.player.y < roof.lo) { if (ny > roof.lo - 1.2) { ny = roof.lo - 1.2; S.gv.y = Math.min(0, S.gv.y); } }
          else floor = Math.max(floor, roof.hi);
        }
        if (ny <= floor + 0.05) {
          if (floor < 0.5 && !solidAt(nx, nz)) { // the ground: land, keep some of the speed as a run-out
            G.player.set(nx, 0, nz);
            S.land = Math.min(1, Math.abs(S.gv.y) * GLIDE_SCALE / TICK / 10 + 0.35);
            G.pitch = Math.max(G.pitch, -0.25); // look ahead again, not at your feet
            S.vel.set(S.gv.x, S.gv.z).multiplyScalar((GLIDE_SCALE / TICK) * 0.5);
            S.vy = 0; S.prev.copy(G.player);
            set("mode", "walk");
            break;
          }
          ny = floor + 0.05; S.gv.y = Math.max(S.gv.y, 0.02); // skim the roof
        }
        G.player.set(nx, ny, nz);
      }
      if (G.mode === "glide") render.lerpVectors(S.prev, G.player, S.acc / TICK);
      else render.copy(G.player);
      const hs = Math.hypot(S.gv.x, S.gv.z) * GLIDE_SCALE / TICK;
      G.speed = hs;
      if (hs > 0.5) S.heading += wrap(Math.atan2(-S.gv.x, -S.gv.z) - S.heading) * (1 - Math.exp(-t * 6));
    } else {
      [wx, wz] = bend(wx, wz, b);
      const air = G.mode === "air";
      const top = (run ? MOVE.run : MOVE.walk) * (1 - 0.65 * b.u);
      const rate = air ? 2.5 : wl > 0.01 ? 14 : 12; // snappy start + stop on the ground, little control in the air
      const ease = 1 - Math.exp(-t * rate);
      S.vel.x += (wx * top - S.vel.x) * ease;
      S.vel.y += (wz * top - S.vel.y) * ease;
      // substeps so fast frames can't tunnel through thin walls
      const stepLen = S.vel.length() * t, n = Math.max(1, Math.ceil(stepLen / 0.15));
      for (let i = 0; i < n; i++) [px, pz] = resolve(px + (S.vel.x * t) / n, pz + (S.vel.y * t) / n, MOVE.radius);
      [px, pz] = clampBorder(px, pz, b, t);
      if (air) {
        S.vy = Math.max(-40, S.vy - MOVE.gravity * t);
        py += S.vy * t;
        if (py <= 0) { py = 0; S.vy = 0; set("mode", "walk"); }
      } else py = 0;
      // real speed after collisions (walking into a wall shouldn't animate a sprint)
      G.speed = t > 0 ? Math.hypot(px - G.player.x, pz - G.player.z) / t : 0;
      G.player.set(px, py, pz);
      // inside something (an era switch, a bad landing): slide out to the nearest place you can stand
      if (!S.rescue && G.mode === "walk" && solidAt(px, pz)) {
        const to = nearestSafe(px, pz);
        if (to) S.rescue = { fx: px, fz: pz, tx: to.x, tz: to.z, t: 0 };
      }
      if (S.rescue) {
        const r = S.rescue;
        r.t = Math.min(1, r.t + t / 0.45);
        const e = r.t * r.t * (3 - 2 * r.t);
        G.player.x = r.fx + (r.tx - r.fx) * e; G.player.z = r.fz + (r.tz - r.fz) * e;
        S.vel.set(0, 0);
        if (r.t >= 1) S.rescue = null;
      }
      render.copy(G.player);
      if (G.speed > 0.15) S.heading += wrap(Math.atan2(-S.vel.x, -S.vel.y) - S.heading) * (1 - Math.exp(-t * 12));
    }
    set("card", nearestCard(render.x, render.z, G.era, G.card));

    // --- walker
    const pose = G.mode === "glide" ? "glide" : G.mode === "air" ? "air" : G.speed > 6.5 ? "run" : G.speed > 0.3 ? "walk" : "idle";
    walker.root.position.copy(render);
    // bank: roll into the turn by how fast the heading is swinging (yaw rate), smoothed
    const yr = t > 0 ? wrap(G.yaw - S.lastYaw) / t : 0;
    S.lastYaw = G.yaw;
    S.yawRate += (yr - S.yawRate) * (1 - Math.exp(-t * 6));
    const bankTo = G.mode === "glide" ? THREE.MathUtils.clamp(S.yawRate * FLY.bank, -FLY.maxBank, FLY.maxBank) : 0;
    S.roll += (bankTo - S.roll) * (1 - Math.exp(-t * 5));
    S.land *= Math.exp(-t * 5);
    walker.root.rotation.order = "YXZ";
    walker.root.rotation.y = S.heading;
    walker.root.rotation.z = -S.roll;
    walker.update(pose, G.speed, t, G.pitch);
    placeShadow(lights().blob, render.x, render.y, render.z, walker.root.visible);
    STATS.pose = pose;

    // --- lantern + a soft rim from behind the camera so you're readable at night
    const night = G.lamps;
    walker.hand.getWorldPosition(tmp);
    lantern.position.copy(tmp); lantern.intensity = night * 7;
    STATS.lantern = lantern.intensity;
    rim.position.set(render.x - fx * 1.4, render.y + 1.9, render.z - fz * 1.4); rim.intensity = night * 7;
    lanternGlow.emissiveIntensity = night * 4;

    // --- camera: orbit behind, smoothed target, pulled in before it can enter a wall
    // portrait phones: keep at least ~48° across, or you'd see a sliver and lose the tower's top
    const aspect = size.width / size.height, minV = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(24)) / aspect));
    const fov = Math.min(88, Math.max(CAM.fov + (flying ? Math.min(18, G.speed * 0.32) : 0), minV));
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * (1 - Math.exp(-t * 4)); cam.updateProjectionMatrix(); }
    const want = tmp.set(render.x, render.y + CAM.height - S.land * 0.45, render.z);
    if (S.snap) { S.target.copy(want); S.camDist = CAM.dist; S.snap = false; }
    else {
      // flying: the camera trails a beat behind sideways, but keeps your height, or a fast climb leaves it
      // below you and the view tips down as it catches up
      const ty = S.target.y; S.target.lerp(want, 1 - Math.exp(-t * (flying ? 7 : 12)));
      if (flying) S.target.y = ty + (want.y - ty) * (1 - Math.exp(-t * 30));
    }
    const maxD = flying ? CAM.flyDist + Math.min(6, G.speed * 0.1) : CAM.dist; // and drops back as you speed up
    const bx = Math.sin(G.yaw) * Math.cos(G.pitch), by = Math.sin(G.pitch), bz = Math.cos(G.yaw) * Math.cos(G.pitch);
    // camera sits behind and a little above; pitching up lowers it toward the ground. pulled in close
    // (wall behind), it rises to look over the walker's head instead of into their back
    const camY = (d: number) => S.target.y + 0.45 - by * d * (flying ? 1 : 0.55) + Math.max(0, maxD - d) * 0.22;
    let free = maxD;
    for (let d = 0.3; d <= maxD; d += 0.2) {
      const x = S.target.x + bx * d, z = S.target.z + bz * d;
      if (distance(x, z, camY(d) - 0.3, 1) < CAM.radius) { free = Math.max(0.3, d - 0.2); break; }
    }
    S.camDist = free < S.camDist ? free : S.camDist + (free - S.camDist) * (1 - Math.exp(-t * 4));
    const d = S.camDist;
    cam.position.set(S.target.x + bx * d, Math.max(0.35, camY(d)), S.target.z + bz * d);
    cam.lookAt(S.target.x - bx * 8, S.target.y + 0.2 + Math.tan(G.pitch) * 8 * (flying ? 1 : 0.9), S.target.z - bz * 8);
    if (Math.abs(S.roll) > 1e-3) cam.rotateZ(-S.roll * 0.3); // the horizon tilts a little with the bank
    // near stays fixed: the post effects read it once at startup, and the log depth buffer keeps far stuff clean
    G.camera.copy(cam.position);
    // camera jammed right up against the walker: hide them rather than fill the screen with a coat
    walker.root.visible = G.character && d > 1.15;
    // dev "peek": jc.view(dx, dy, dz, 0, 0, 0, 1) orbits a camera at that offset from the walker while the game runs
    if (view && view[6] === 1) { cam.position.set(render.x + view[0], render.y + 1 + view[1], render.z + view[2]); cam.lookAt(render.x, render.y + 1, render.z); walker.root.visible = true; }
  });

  return null;
}
