"use client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { LOOKS, sunDirection, timeFromUrl, type Look, type TimeKey } from "@/lib/look";
import { U } from "@/lib/materials";
import Sky, { skyUniforms } from "./fx/Sky";
import { GradeEffect, HeightFogEffect } from "./fx/effects";
import Tower from "./world/Tower";
import Novagems, { gemUniforms } from "./world/Novagems";
import Palaces, { windowGlow } from "./world/Palaces";
import Gardens, { lampGlobe } from "./world/Gardens";
import Beams, { beamUniforms, sourceGlow } from "./world/Beams";
import Context from "./world/Context";
import { waterSky } from "./world/Water";
import Player from "./Player";
import { G, useGame } from "@/lib/game";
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

// shared shader uniforms for a look. runs during render so the environment capture sees the right sky
function applyLook(look: Look) {
  const dir = sunDirection(look);
  skyUniforms.uSunDir.value.copy(dir);
  skyUniforms.uZenith.value.set(look.skyZenith); skyUniforms.uHorizon.value.set(look.skyHorizon);
  skyUniforms.uGlow.value.set(look.skyGlow); skyUniforms.uFog.value.set(look.fogColor);
  skyUniforms.uSunI.value = look.sunElevation > -1 ? 1 : 0;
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
}

function Lighting({ time }: { time: TimeKey }) {
  const look = LOOKS[time];
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const { scene } = useThree();
  const dir = useMemo(() => sunDirection(look), [look]);
  useEffect(() => {
    const l = sun.current!;
    const center = new THREE.Vector3(-10, 0, 30);
    l.position.copy(center).addScaledVector(dir, 900);
    l.target.position.copy(center); scene.add(l.target);
    const c = l.shadow.camera as THREE.OrthographicCamera;
    c.left = -230; c.right = 230; c.top = 230; c.bottom = -230; c.near = 100; c.far = 2200;
    c.updateProjectionMatrix();
    l.shadow.bias = -0.0003; l.shadow.normalBias = 0.5; l.shadow.radius = 4;
  }, [dir, look, scene]);
  return (
    <>
      <directionalLight ref={sun} color={look.sunColor} intensity={look.sunIntensity} castShadow shadow-mapSize={[4096, 4096]} />
      {/* lamp standards on the pool terraces: real warm pools of light on the paving at night */}
      {LAMP_LIGHTS.map(([x, z], i) => (
        <pointLight key={i} position={[x, 6.2, z]} color="#ffc27a" intensity={look.lamps * 260} distance={34} decay={2} />
      ))}
      <hemisphereLight ref={hemi} args={[look.ambient, time === "night" ? "#5a4130" : "#6b5a3e", look.ambientIntensity]} />
    </>
  );
}

function Post({ time }: { time: TimeKey }) {
  const look = LOOKS[time];
  const fog = useMemo(() => new HeightFogEffect(), []);
  const tm = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("tm") : null;
  const grade = useMemo(() => new GradeEffect(), []);
  const { camera } = useThree();
  useEffect(() => {
    fog.uniforms.get("uFogColor")!.value.set(look.fogColor);
    fog.uniforms.get("uSunColor")!.value.set(look.sunElevation > -2 ? look.skyGlow : "#000000");
    fog.uniforms.get("uSunDir")!.value.copy(sunDirection(look));
    fog.uniforms.get("uDensity")!.value = look.fogDensity;
    fog.uniforms.get("uFalloff")!.value = look.fogFalloff;
    fog.uniforms.get("uExposure")!.value = look.exposure;
    fog.uniforms.get("uBorder")!.value.set(BORDER.x, BORDER.z, BORDER.r0, BORDER.r1);
    // the haze matches the horizon so the edge reads as distance, not a wall
    fog.uniforms.get("uHaze")!.value.set(look.fogColor).lerp(new THREE.Color(look.skyHorizon), 0.75).multiplyScalar(look.skyGain * 0.92);
    const night = time === "night";
    grade.uniforms.get("uShadow")!.value.set(night ? "#3a2a6a" : "#2b4f7a");
    grade.uniforms.get("uHigh")!.value.set(night ? "#ffbf80" : "#ffb070");
  }, [fog, grade, look, time]);
  useFrame(() => fog.sync(camera));
  return (
    <EffectComposer multisampling={0} frameBufferType={THREE.HalfFloatType} enableNormalPass={false}>
      <N8AO aoRadius={4.5} distanceFalloff={0.8} intensity={time === "night" ? 3.6 : 2.6} quality="high" halfRes={false} color="#1a1410" />
      <primitive object={fog} />
      <Bloom luminanceThreshold={1.05} luminanceSmoothing={0.25} intensity={time === "night" ? 1.25 : 0.5} mipmapBlur radius={0.75} />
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
    U.uTime.value += Math.min(dt, 0.05);
    // tests wait for this: set after a couple of real frames so shadows + env are in
    if (++frames.current === 3) document.body.dataset.ready = "1";
  });
  return null;
}

export default function Scene() {
  const [time] = useState<TimeKey>(() => (G.time = timeFromUrl()));
  useEffect(() => () => { delete document.body.dataset.ready; }, []);
  const look = LOOKS[time];
  applyLook(look);
  return (
    <Canvas
      shadows="soft"
      dpr={[1, 2]}
      gl={{ antialias: false, powerPreference: "high-performance", toneMapping: THREE.NoToneMapping, outputColorSpace: THREE.SRGBColorSpace, stencil: false }}
      camera={{ fov: 52, near: 0.5, far: 90000, position: [0, 2, 100] }}
      onCreated={({ gl }) => { gl.toneMappingExposure = look.exposure; }}
    >
      <Rig />
      <Player />
      <Ticker />
      <Lighting time={time} />
      <Environment key={time} resolution={128} frames={1} near={1} far={100000} environmentIntensity={time === "night" ? 0.3 : 1.0}>
        <Sky />
      </Environment>
      <Sky />
      <Context />
      <Gardens />
      <Palaces />
      <Tower />
      <Novagems />
      <Beams />
      <Post time={time} />
    </Canvas>
  );
}
