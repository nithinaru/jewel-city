import { BlendFunction, Effect, EffectAttribute } from "postprocessing";
import * as THREE from "three";
import world from "@/lib/world.json";

// exposure lives here too since it's the first hdr pass.
// exponential height fog off the bay, rebuilt from the depth buffer. sun-colored where you look toward the sun.
const fogFrag = /* glsl */ `
  uniform mat4 uProjInv; uniform mat4 uCamWorld; uniform vec3 uCamPos;
  uniform vec3 uFogColor; uniform vec3 uSunColor; uniform vec3 uSunDir;
  uniform float uDensity; uniform float uFalloff; uniform float uBase; uniform float uExposure;
  uniform vec4 uBorder; uniform vec3 uHaze;
  uniform float uGlow; uniform float uBeams; uniform vec3 uScint;
  // light scattered in the fog around a bright source: a gaussian blob integrated along the view ray
  // (closest approach + erf over the visible segment), so it sits in the air, in front of what's behind it
  float erfa(float x){ float x2 = x * x; float a = 0.147; return sign(x) * sqrt(1.0 - exp(-x2 * (1.2732 + a * x2) / (1.0 + a * x2))); }
  float scatter(vec3 o, vec3 rd, float L, vec3 P, float sig){
    vec3 op = P - o; float t0 = dot(op, rd); float d2 = max(dot(op, op) - t0 * t0, 0.0);
    float k = 0.70710678 / sig;
    float seg = 0.5 * (erfa((L - t0) * k) - erfa(-t0 * k));
    return exp(-d2 / (2.0 * sig * sig)) * seg;
  }
  vec3 glows(vec3 o, vec3 rd, float L){
    // the floodlit tower of jewels: a soft halo hugging the shaft, strongest up the crown
    vec3 g = vec3(1.0, 0.93, 0.82) * (scatter(o, rd, L, vec3(0.0, 60.0, 0.0), 14.0) * 0.14 + scatter(o, rd, L, vec3(0.0, 104.0, 0.0), 11.0) * 0.24) /* tight: a halo round the crown, not a grey wash */ * uGlow;
    // the scintillator's 48 arc lights in the bay fog: a broad violet haze where the beams start
    g += vec3(0.62, 0.42, 1.0) * (scatter(o, rd, L, uScint + vec3(0.0, 25.0, 0.0), 110.0) * 0.3 + scatter(o, rd, L, uScint + vec3(0.0, 10.0, 0.0), 55.0) * 0.45) * uBeams;
    return g;
  }
  void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor){
    vec4 ndc = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    vec4 vp = uProjInv * ndc; vp /= vp.w;
    vec3 wp = (uCamWorld * vp).xyz;
    vec3 ray = wp - uCamPos;
    float dist = length(ray);
    vec3 rd = ray / max(dist, 1e-4);
    if (depth >= 0.9999995) { // sky: only the glows, out to a few km
      outputColor = vec4((inputColor.rgb + glows(uCamPos, rd, 6000.0)) * uExposure, inputColor.a); return;
    }
    // integral of density * exp(-falloff * (y - base)) along the ray
    float h0 = uCamPos.y - uBase;
    float k = uFalloff * rd.y * dist;
    float integ = uDensity * exp(-uFalloff * h0) * dist * (abs(k) > 1e-4 ? (1.0 - exp(-k)) / k : 1.0);
    float f = 1.0 - exp(-integ);
    // the golden gate is the 2026 hero: let it cut through the haze more than the hills behind it
    vec2 bs = vec2(${world.bridge.south[0].toFixed(1)}, ${world.bridge.south[1].toFixed(1)}), be = vec2(${world.bridge.north[0].toFixed(1)}, ${world.bridge.north[1].toFixed(1)}) - bs;
    float bu = clamp(dot(wp.xz - bs, be) / dot(be, be), 0.0, 1.0);
    f *= 1.0 - 0.5 * step(length(wp.xz - bs - be * bu), 45.0) * step(3.0, wp.y);
    float mu = max(dot(rd, uSunDir), 0.0);
    vec3 fc = uFogColor + uSunColor * (pow(mu, 8.0) * 0.45 + pow(mu, 40.0) * 0.5);
    vec3 col = mix(inputColor.rgb, fc, clamp(f, 0.0, 0.97)) + glows(uCamPos, rd, dist);
    // soft world edge: past r0 everything melts into haze, except tall, far silhouettes rising above it
    float rad = length(wp.xz - uBorder.xy);
    float edge = smoothstep(uBorder.z - 90.0, uBorder.w - 30.0, rad) * smoothstep(4.0, 34.0, dist); // the walker stays crisp
    edge *= 1.0 - smoothstep(1.0, 26.0, wp.y) * smoothstep(uBorder.w + 300.0, uBorder.w + 900.0, rad); // bridge + headlands stand clear
    // the city behind (hills, houses, downtown) only goes hazy, the flat ground still melts away
    col = mix(col, uHaze, edge * mix(0.96, 0.4, smoothstep(2.0, 24.0, wp.y)));
    outputColor = vec4(col * uExposure, inputColor.a);
  }
`;

export class HeightFogEffect extends Effect {
  constructor() {
    super("HeightFog", fogFrag, {
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, THREE.Uniform>([
        ["uProjInv", new THREE.Uniform(new THREE.Matrix4())],
        ["uCamWorld", new THREE.Uniform(new THREE.Matrix4())],
        ["uCamPos", new THREE.Uniform(new THREE.Vector3())],
        ["uFogColor", new THREE.Uniform(new THREE.Color())],
        ["uSunColor", new THREE.Uniform(new THREE.Color())],
        ["uSunDir", new THREE.Uniform(new THREE.Vector3(0, 1, 0))],
        ["uDensity", new THREE.Uniform(0.001)],
        ["uFalloff", new THREE.Uniform(0.01)],
        ["uBase", new THREE.Uniform(0)],
        ["uExposure", new THREE.Uniform(1)],
        ["uBorder", new THREE.Uniform(new THREE.Vector4(0, 0, 1e5, 1e5))],
        ["uHaze", new THREE.Uniform(new THREE.Color())],
        ["uGlow", new THREE.Uniform(0)],
        ["uBeams", new THREE.Uniform(0)],
        ["uScint", new THREE.Uniform(new THREE.Vector3(world.scintillator.pos[0], 0, world.scintillator.pos[1]))],
      ]),
    });
  }
  sync(camera: THREE.Camera) {
    this.uniforms.get("uProjInv")!.value.copy((camera as THREE.PerspectiveCamera).projectionMatrixInverse);
    this.uniforms.get("uCamWorld")!.value.copy(camera.matrixWorld);
    this.uniforms.get("uCamPos")!.value.setFromMatrixPosition(camera.matrixWorld);
  }
}

// the grade, after tone mapping: split tone (cool-ish shadows, warm highlights for 1915), gentle s-curve
const gradeFrag = /* glsl */ `
  uniform vec3 uShadow; uniform vec3 uHigh; uniform float uContrast; uniform float uSat; uniform float uLift;
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
    vec3 c = inputColor.rgb;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c += uShadow * (1.0 - smoothstep(0.0, 0.5, l)) * 0.06 + uHigh * smoothstep(0.4, 1.0, l) * 0.05;
    c = mix(vec3(l), c, uSat);
    c = (c - 0.5) * uContrast + 0.5;
    c = c * (1.0 - uLift) + uLift;
    outputColor = vec4(clamp(c, 0.0, 1.0), inputColor.a);
  }
`;

export class GradeEffect extends Effect {
  constructor() {
    super("Grade", gradeFrag, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, THREE.Uniform>([
        ["uShadow", new THREE.Uniform(new THREE.Color("#2b4f7a"))],
        ["uHigh", new THREE.Uniform(new THREE.Color("#ffb070"))],
        ["uContrast", new THREE.Uniform(1.06)],
        ["uSat", new THREE.Uniform(0.96)],
        ["uLift", new THREE.Uniform(0.012)],
      ]),
    });
  }
}
