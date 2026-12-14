// the renderer runs a logarithmic depth buffer (no z-fighting at a few km). our own ShaderMaterials have to
// write the same depth or they'd sort wrong against everything else: this patches a vertex/fragment pair
export function logDepthVert(src: string) {
  return "varying float jcFragDepth;\n" + src.replace(/(gl_Position\s*=[^;]*;)/, "$1\n    jcFragDepth = 1.0 + gl_Position.w;");
}
export function logDepthFrag(src: string) {
  return "uniform float logDepthBufFC;\nvarying float jcFragDepth;\n" + src.replace(/void\s+main\s*\(\s*\)\s*\{/, "void main(){\n    gl_FragDepth = log2(jcFragDepth) * logDepthBufFC * 0.5;");
}
