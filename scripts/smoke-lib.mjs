const lib = await import("../dist-lib/webgpu-render-kernel.js");

const required = [
  "initWebGPU",
  "FrameRenderer",
  "OrbitCamera",
  "createBoxGeometry",
  "uploadGeometry",
  "Profiler",
  "RenderGraph",
  "TransientTexturePool",
  "UniformRingAllocator",
  "UniformRingBuffer",
  "createParticleBuffers",
  "createParticleData",
  "resolveParticleCount",
  "resolveParticleSpread",
  "defaultShaderSources",
];

const missing = required.filter((name) => !(name in lib));
if (missing.length > 0) {
  console.error(`lib smoke failed, missing exports: ${missing.join(", ")}`);
  process.exit(1);
}

console.log(`lib smoke ok: ${Object.keys(lib).length} exports`);