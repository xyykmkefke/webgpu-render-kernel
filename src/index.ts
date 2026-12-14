export { initWebGPU } from "./core/device";
export type { WebGPUContext } from "./core/device";

export { FrameRenderer } from "./renderer/frame-renderer";
export { uploadGeometry } from "./renderer/mesh";
export type { GeometryData, GpuMesh } from "./renderer/mesh";
export { createBoxGeometry } from "./geometry/box";
export type { BoxGeometry } from "./geometry/box";
export { extractGltfPrimitive, loadGltfMesh } from "./geometry/gltf";

export { OrbitCamera } from "./scene/orbit-camera";
export type { OrbitCameraOptions } from "./scene/orbit-camera";
export { Scene, identityMat4 } from "./scene/scene";
export type { SceneInstance } from "./scene/scene";

export { Profiler } from "./profiler/profiler";
export { FrameStats } from "./profiler/frame-stats";
export { GpuTimer } from "./profiler/gpu-timer";
export type { GpuPassTiming } from "./profiler/gpu-timer";

export { RenderGraph } from "./graph/render-graph";
export type { RenderPassNode } from "./graph/render-graph";

export { TransientTexturePool } from "./resource/texture-pool";
export type {
  TransientTextureDescriptor,
  TexturePoolStats,
} from "./resource/texture-pool";
export { UniformRingAllocator, UniformRingBuffer } from "./resource/uniform-ring";

export {
  createParticleBuffers,
  createParticleData,
  DEFAULT_PARTICLE_COUNT,
  DEFAULT_PARTICLE_SPREAD,
  MAX_PARTICLE_COUNT,
  PARTICLE_PRESETS,
  particleScaleFor,
  resolveParticleCount,
  resolveParticleSpread,
} from "./particles/particle-buffer";
export type { ParticleBuffers } from "./particles/particle-buffer";

export { defaultShaderSources } from "./shaders";
export type { ShaderSources } from "./shaders";