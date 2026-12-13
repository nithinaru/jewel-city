import { BlendFunction, Effect, EffectAttribute } from "postprocessing";
import * as THREE from "three";

// exposure lives here too since it's the first hdr pass.
// exponential height fog off the bay, rebuilt from the depth buffer. sun-colored where you look toward the sun.
const fogFrag = /* glsl */ `
  uniform mat4 uProjInv; uniform mat4 uCamWorld; uniform vec3 uCamPos;
  uniform vec3 uFogColor; uniform vec3 uSunColor; uniform vec3 uSunDir;
  uniform float uDensity; uniform float uFalloff; uniform float uBase; uniform float uExposure;
  uniform vec4 uBorder; uniform vec3 uHaze;
  void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor){
    if (depth >= 0.9999995) { outputColor = vec4(inputColor.rgb * uExposure, inputColor.a); return; }
    vec4 ndc = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    vec4 vp = uProjInv * ndc; vp /= vp.w;
    vec3 wp = (uCamWorld * vp).xyz;
    vec3 ray = wp - uCamPos;
    float dist = length(ray);
    vec3 rd = ray / max(dist, 1e-4);
    // integral of density * exp(-falloff * (y - base)) along the ray
    float h0 = uCamPos.y - uBase;
    float k = uFalloff * rd.y * dist;
    float integ = uDensity * exp(-uFalloff * h0) * dist * (abs(k) > 1e-4 ? (1.0 - exp(-k)) / k : 1.0);
    float f = 1.0 - exp(-integ);
    float mu = max(dot(rd, uSunDir), 0.0);
    vec3 fc = uFogColor + uSunColor * (pow(mu, 8.0) * 0.45 + pow(mu, 40.0) * 0.5);
    vec3 col = mix(inputColor.rgb, fc, clamp(f, 0.0, 0.97));
    // soft world edge: past r0 everything melts into haze, except tall, far silhouettes rising above it
    float rad = length(wp.xz - uBorder.xy);
    float edge = smoothstep(uBorder.z - 90.0, uBorder.w - 30.0, rad) * smoothstep(4.0, 34.0, dist); // the walker stays crisp
    edge *= 1.0 - smoothstep(12.0, 70.0, wp.y) * smoothstep(uBorder.w + 300.0, uBorder.w + 900.0, rad);
    col = mix(col, uHaze, edge * 0.96);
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
