"use client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { LOOKS, lerpLook, sunDirection, type Look, type TimeKey } from "@/lib/look";
import { U } from "@/lib/materials";
import Sky, { skyUniforms } from "./fx/Sky";
import { GradeEffect, HeightFogEffect } from "./fx/effects";
import Tower from "./world/Tower";
import Novagems, { gemUniforms } from "./world/Novagems";
import Palaces, { FineArts, windowGlow } from "./world/Palaces";
import Marina from "./world/Marina";
import Bridge, { bridgeLights } from "./world/Bridge";
import { ERA } from "@/lib/era";
import { setSolidEra } from "@/lib/colliders";
import { MORPH_AT, filmEra, filmShot, filmTime } from "@/lib/film";
import Gardens, { lampGlobe } from "./world/Gardens";
import Beams, { beamUniforms, sourceGlow } from "./world/Beams";
import Context from "./world/Context";
import { waterSky } from "./world/Water";
import Player from "./Player";
import { G, set, useGame } from "@/lib/game";
import { BORDER } from "@/lib/colliders";

// the hero spot: street level in the south gardens, looking up at the tower of jewels
export const HERO = {
  desktop: { pos: new THREE.Vector3(-49, 1.65, 141.5), target: new THREE.Vector3(0, 41, 0), fov: 58 },
  mobile: { pos: new THREE.Vector3(-49, 1.65, 141.5), target: new THREE.Vector3(0, 52, 0), fov: 72 },
};

// the balustrade lamps nearest the hero spot (positions from Gardens' terrace layout)
const LAMP_LIGHTS: [number, number][] = [[-20.9, 102.4], [-48.3, 102.4], [-75.7, 102.4], [-20.9, 144.7], [-75.7, 144.7]];

// the title screen's backdrop: the approved hero frame. once you hit Play the player camera takes over
function Rig() {
  const size = useThree((s) => s.size);
  const get = useThree((s) => s.get);
  const started = useGame((g) => g.started);
  useEffect(() => {
    if (started) return;
    const v = size.width < size.height ? HERO.mobile : HERO.desktop;
    const cam = get().camera as THREE.PerspectiveCamera;
    cam.position.copy(v.pos); cam.fov = v.fov; cam.near = 0.5; cam.far = 90000;
    cam.lookAt(v.target); cam.updateProjectionMatrix();
  }, [get, size, started]);
  return null;
}

// the look on screen right now: blends toward LOOKS[G.time] over a couple of seconds when T is pressed
const CUR: Look = { ...LOOKS.golden };
const FROM: Look = { ...LOOKS.golden };
const BLEND = { target: "golden" as TimeKey, k: 1, dur: 2.2 };
export function snapLook(t: TimeKey) { Object.assign(CUR, LOOKS[t]); Object.assign(FROM, LOOKS[t]); BLEND.target = t; BLEND.k = 1; }

// shared shader uniforms for a look
const nightness = (l: Look) => l.flood; // 0 by day, 1 at night
function applyLook(look: Look) {
  const dir = sunDirection(look);
  skyUniforms.uSunDir.value.copy(dir);
  skyUniforms.uZenith.value.set(look.skyZenith); skyUniforms.uHorizon.value.set(look.skyHorizon);
  skyUniforms.uGlow.value.set(look.skyGlow); skyUniforms.uFog.value.set(look.fogColor);
  skyUniforms.uSunI.value = THREE.MathUtils.smoothstep(look.sunElevation, -3, 1);
  skyUniforms.uGain.value = look.skyGain;
  gemUniforms.uSunDir.value.copy(dir); gemUniforms.uSunColor.value.set(look.sunColor);
  gemUniforms.uSunI.value = look.sunIntensity / 5;
  gemUniforms.uSkyZenith.value.set(look.skyZenith); gemUniforms.uSkyHorizon.value.set(look.skyHorizon);
  gemUniforms.uNight.value = look.flood;
  gemUniforms.uSkyGain.value = look.skyGain;
  U.uFlood.value = look.flood;
  waterSky.value.set(look.skyHorizon).multiplyScalar(look.skyGain * 0.5);
  beamUniforms.uBeams.value = look.beams;
  sourceGlow.opacity = look.beams * 0.85;
  lampGlobe.emissiveIntensity = look.lamps * 3.2;
  windowGlow.emissiveIntensity = look.flood * 1.7;
  G.sun.elevation = look.sunElevation; G.sun.intensity = look.sunIntensity;
  G.lamps = look.lamps;
  for (const m of bridgeLights) m.emissiveIntensity = look.lamps * 2.5;
  // the tower's lights go down with it
  beamUniforms.uBeams.value = look.beams * G.eraT;
  sourceGlow.opacity = look.beams * 0.85 * G.eraT;
  G.beams = look.beams > 0.05 && G.eraT > 0.5 ? 48 : 0;
}

const FILM_ORIGIN = new THREE.Vector3(), FILM_TMP = new THREE.Vector3();

// ?film=1: steps the film clock (unless ?t= pinned it) and flies the camera. runs before everything else
const FILM_TARGET = new THREE.Vector3();
function FilmDirector() {
  useFrame((state, dt) => {
    const f = G.film;
    if (!f) return;
    if (!f.paused) f.t = Math.min(f.duration, f.t + Math.min(dt, 0.1));
    const cam = state.camera as THREE.PerspectiveCamera;
    filmShot(f.t, cam.position, FILM_TARGET);
    cam.lookAt(FILM_TARGET);
    if (cam.fov !== 55) { cam.fov = 55; cam.near = 0.5; cam.far = 90000; cam.updateProjectionMatrix(); }
    U.uTime.value = 40 + f.t; // gems, water and beams move on the film clock too
  }, -5);
  return null;
}

// E: everything from one era sinks while the other rises, as a wave out from where you stand.
// both eras are built up front and drawn for the first frames so nothing compiles or loads mid-morph
const MORPH = { dur: 2.4, p: 1, from: G.eraT, to: G.eraT, warm: 0 }; // starts wherever ?era= put us
function EraDirector() {
  const { scene } = useThree();
  useFrame((_, dt) => {
    if (G.film) {
      const e = filmEra(G.film.t);
      set("era", e.era); G.eraT = e.eraT; setSolidEra(e.era);
      filmShot(MORPH_AT, FILM_ORIGIN, FILM_TMP); // the wave starts where the camera is when it begins
      ERA.uEraOrigin.value.set(FILM_ORIGIN.x, FILM_ORIGIN.z);
      MORPH.from = MORPH.to = e.era === "1915" ? 1 : 0; MORPH.p = 1;
    }
    const want = G.film ? MORPH.to : G.era === "1915" ? 1 : 0;
    if (want !== MORPH.to) {
      MORPH.from = G.eraT; MORPH.to = want; MORPH.p = 0;
      ERA.uEraOrigin.value.set(G.started ? G.player.x : 0, G.started ? G.player.z : 100);
    }
    if (MORPH.p < 1) {
      MORPH.p = Math.min(1, MORPH.p + Math.min(dt, 0.05) / MORPH.dur);
      const e = MORPH.p * MORPH.p * (3 - 2 * MORPH.p);
      G.eraT = MORPH.from + (MORPH.to - MORPH.from) * e;
      if (MORPH.p >= 0.5) setSolidEra(G.era);
    }
    ERA.uEraT.value = G.eraT;
    ERA.uEraTo.value = MORPH.to;
    const warm = MORPH.warm++ < 4;
    scene.traverse((o) => {
      const era = o.userData.jcEra as string | undefined;
      if (!era || o.type !== "Group" && !(o as THREE.Mesh).isMesh) return;
      if (o.parent?.userData.jcEra) return; // just the roots
      const up = era === "1915" ? G.eraT : 1 - G.eraT;
      o.visible = warm || up > 0.001;
    });
  }, -3);
  return null;
}

// steps the blend every frame; the environment map is recaptured once a blend settles
function TimeDirector() {
  useFrame((_, dt) => {
    if (G.film) {
      const f = filmTime(G.film.t);
      set("time", f.time);
      lerpLook(CUR, LOOKS[f.from], LOOKS[f.time], f.k);
      Object.assign(FROM, LOOKS[f.from]); BLEND.target = f.time; BLEND.k = f.k;
      set("envTime", f.settled);
      applyLook(CUR);
      return;
    }
    if (G.time !== BLEND.target) { Object.assign(FROM, CUR); BLEND.target = G.time; BLEND.k = 0; }
    if (BLEND.k < 1) {
      BLEND.k = Math.min(1, BLEND.k + dt / BLEND.dur);
      const e = BLEND.k * BLEND.k * (3 - 2 * BLEND.k);
      lerpLook(CUR, FROM, LOOKS[BLEND.target], e);
      if (BLEND.k === 1) set("envTime", BLEND.target);
    }
    applyLook(CUR);
  }, -2);
  return null;
}

function Lighting() {
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const lamps = useRef<(THREE.PointLight | null)[]>([]);
  const { scene } = useThree();
  const center = useMemo(() => new THREE.Vector3(-10, 0, 30), []);
  const dir = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => {
    const l = sun.current!;
    l.target.position.copy(center); scene.add(l.target);
    const c = l.shadow.camera as THREE.OrthographicCamera;
    c.left = -230; c.right = 230; c.top = 230; c.bottom = -230; c.near = 100; c.far = 2200;
    c.updateProjectionMatrix();
    l.shadow.bias = -0.0003; l.shadow.normalBias = 0.5; l.shadow.radius = 4;
  }, [center, scene]);
  useFrame(() => {
    const l = sun.current!, h = hemi.current!;
    // below the horizon the sun light just fades; keep its direction above ground so shadows don't flip
    sunDirection({ ...CUR, sunElevation: Math.max(CUR.sunElevation, 2) }, dir);
    l.position.copy(center).addScaledVector(dir, 900);
    l.color.set(CUR.sunColor); l.intensity = CUR.sunIntensity;
    l.castShadow = CUR.sunIntensity > 0.05;
    h.color.set(CUR.ambient); h.groundColor.set(nightness(CUR) > 0.5 ? "#5a4130" : "#6b5a3e"); h.intensity = CUR.ambientIntensity;
    for (const p of lamps.current) if (p) p.intensity = CUR.lamps * 260 * G.eraT; // the 1915 garden lamps
  }, -1);
  return (
    <>
      <directionalLight ref={sun} castShadow shadow-mapSize={[4096, 4096]} />
      {/* lamp standards on the pool terraces: real warm pools of light on the paving at night */}
      {LAMP_LIGHTS.map(([x, z], i) => (
        <pointLight key={i} ref={(r) => { lamps.current[i] = r; }} position={[x, 6.2, z]} color="#ffc27a" intensity={0} distance={34} decay={2} />
      ))}
      <hemisphereLight ref={hemi} />
    </>
  );
}

const cShadowDay = new THREE.Color("#2b4f7a"), cShadowNight = new THREE.Color("#3a2a6a");
const cHighDay = new THREE.Color("#ffb070"), cHighNight = new THREE.Color("#ffbf80");
function Post() {
  const fog = useMemo(() => new HeightFogEffect(), []);
  const tm = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("tm") : null;
  const grade = useMemo(() => new GradeEffect(), []);
  const bloom = useRef<{ intensity: number } | null>(null);
  const ao = useRef<{ configuration: { intensity: number } } | null>(null);
  const { camera } = useThree();
  // on big screens (1440p+) the ao pass runs at half res: same look at that pixel density, ~20% of the frame back
  const big = useThree((s) => s.size.width * s.size.height * s.viewport.dpr * s.viewport.dpr > 2.6e6);
  const horizon = useMemo(() => new THREE.Color(), []);
  useEffect(() => { fog.uniforms.get("uBorder")!.value.set(BORDER.x, BORDER.z, BORDER.r0, BORDER.r1); }, [fog]);
  useFrame(() => {
    const n = nightness(CUR);
    fog.uniforms.get("uFogColor")!.value.set(CUR.fogColor);
    fog.uniforms.get("uSunColor")!.value.set(CUR.skyGlow).multiplyScalar(THREE.MathUtils.smoothstep(CUR.sunElevation, -4, 0));
    sunDirection(CUR, fog.uniforms.get("uSunDir")!.value);
    fog.uniforms.get("uDensity")!.value = CUR.fogDensity;
    fog.uniforms.get("uFalloff")!.value = CUR.fogFalloff;
    fog.uniforms.get("uExposure")!.value = CUR.exposure;
    // the haze matches the horizon so the edge reads as distance, not a wall
    fog.uniforms.get("uHaze")!.value.set(CUR.fogColor).lerp(horizon.set(CUR.skyHorizon), 0.75).multiplyScalar(CUR.skyGain * 0.92);
    fog.uniforms.get("uBeams")!.value = CUR.beams * G.eraT;
    fog.uniforms.get("uGlow")!.value = n * G.eraT; // the tower halo goes with the tower
    grade.uniforms.get("uShadow")!.value.copy(cShadowDay).lerp(cShadowNight, n);
    grade.uniforms.get("uHigh")!.value.copy(cHighDay).lerp(cHighNight, n);
    if (bloom.current) bloom.current.intensity = 0.5 + 0.3 * n;
    if (ao.current) ao.current.configuration.intensity = 2.6 + n;
    fog.sync(camera);
  });
  return (
    <EffectComposer multisampling={0} frameBufferType={THREE.HalfFloatType} enableNormalPass={false}>
      <N8AO ref={ao as never} aoRadius={4.5} distanceFalloff={0.8} intensity={2.6} quality="high" halfRes={big} color="#1a1410" />
      <primitive object={fog} />
      <Bloom ref={bloom as never} luminanceThreshold={1.05} luminanceSmoothing={0.25} intensity={0.5} mipmapBlur radius={0.75} />
      <ToneMapping mode={tm === "agx" ? ToneMappingMode.AGX : ToneMappingMode.ACES_FILMIC} />
      <primitive object={grade} />
      <Vignette offset={0.3} darkness={0.42} />
      <SMAA />
    </EffectComposer>
  );
}

function Ticker() {
  const frames = useRef(0);
  useFrame((state, dt) => {
    if (process.env.NODE_ENV !== "production") Object.assign(window, { __r3f: state, __U: U });
    if (!G.film) U.uTime.value += Math.min(dt, 0.05);
    // tests wait for this: set after a couple of real frames so shadows + env are in
    if (++frames.current === 3) document.body.dataset.ready = "1";
  });
  return null;
}

export default function Scene() {
  useState(() => { snapLook(G.time); applyLook(CUR); return G.time; }); // lib/game.ts already read ?time / ?film
  const envTime = useGame((g) => g.envTime);
  useEffect(() => () => { delete document.body.dataset.ready; }, []);
  return (
    <Canvas
      shadows="soft"
      dpr={[1, 2]}
      gl={{ antialias: false, powerPreference: "high-performance", toneMapping: THREE.NoToneMapping, outputColorSpace: THREE.SRGBColorSpace, stencil: false }}
      camera={{ fov: 52, near: 0.5, far: 90000, position: [0, 2, 100] }}
    >
      <FilmDirector />
      <EraDirector />
      <TimeDirector />
      <Rig />
      <Player />
      <Ticker />
      <Lighting />
      <Environment key={envTime} resolution={128} frames={1} near={1} far={100000} environmentIntensity={envTime === "night" ? 0.3 : envTime === "blue" ? 0.6 : 1.0}>
        <Sky />
      </Environment>
      <Sky />
      <Context />
      <Gardens />
      <Palaces />
      <FineArts />
      <Marina />
      <Bridge />
      <Tower />
      <Novagems />
      <Beams />
      <Post />
    </Canvas>
  );
}
