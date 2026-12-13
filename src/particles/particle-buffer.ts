export const DEFAULT_PARTICLE_COUNT = 12000;
export const MAX_PARTICLE_COUNT = 500000;
export const DEFAULT_PARTICLE_SPREAD = 2.2;
export const MIN_PARTICLE_SPREAD = 0.5;
export const MAX_PARTICLE_SPREAD = 20;
export const PARTICLE_PRESETS = [10000, 100000, 500000] as const;
export const PARTICLE_STRIDE_FLOATS = 8;

export interface ParticleBuffers {
  a: GPUBuffer;
  b: GPUBuffer;
  count: number;
}

/**
 * 从 URL 查询参数解析粒子数，默认 12000，上限 50 万。
 * 例：?particles=100000
 */
export function resolveParticleCount(search: string): number {
  const raw = new URLSearchParams(search).get("particles");
  if (!raw) {
    return DEFAULT_PARTICLE_COUNT;
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    return DEFAULT_PARTICLE_COUNT;
  }
  return Math.min(Math.floor(value), MAX_PARTICLE_COUNT);
}

/**
 * 从 URL 查询参数解析粒子分布半径，默认 2.2。
 * 例：?spread=5
 */
export function resolveParticleSpread(search: string): number {
  const raw = new URLSearchParams(search).get("spread");
  if (!raw) {
    return DEFAULT_PARTICLE_SPREAD;
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    return DEFAULT_PARTICLE_SPREAD;
  }
  return Math.min(Math.max(value, MIN_PARTICLE_SPREAD), MAX_PARTICLE_SPREAD);
}

/** 粒子越多，单个 billboard 越小，避免叠加过曝。 */
export function particleScaleFor(count: number): number {
  if (count >= 300000) {
    return 0.35;
  }
  if (count >= 50000) {
    return 0.55;
  }
  return 1.0;
}

/**
 * 粒子初始数据：position(3) + life(1) + velocity(3) + seed(1)。
 * 位置分布在半径 spread 的球体内，life 随机，便于错峰重生。
 */
export function createParticleData(
  count = DEFAULT_PARTICLE_COUNT,
  spread = DEFAULT_PARTICLE_SPREAD,
): Float32Array<ArrayBuffer> {
  const data = new Float32Array(count * PARTICLE_STRIDE_FLOATS);

  for (let index = 0; index < count; index += 1) {
    const offset = index * PARTICLE_STRIDE_FLOATS;
    const radius = Math.cbrt(Math.random()) * spread;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const sinPhi = Math.sin(phi);

    data[offset] = radius * sinPhi * Math.cos(theta);
    data[offset + 1] = radius * Math.cos(phi);
    data[offset + 2] = radius * sinPhi * Math.sin(theta);
    data[offset + 3] = 1 + Math.random() * 3;
    data[offset + 4] = 0;
    data[offset + 5] = 0;
    data[offset + 6] = 0;
    data[offset + 7] = Math.random() * 1000;
  }

  return data;
}

export function createParticleBuffers(
  device: GPUDevice,
  count = DEFAULT_PARTICLE_COUNT,
  spread = DEFAULT_PARTICLE_SPREAD,
): ParticleBuffers {
  const data = createParticleData(count, spread);
  const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;

  const a = device.createBuffer({ label: "particles-a", size: data.byteLength, usage });
  const b = device.createBuffer({ label: "particles-b", size: data.byteLength, usage });
  device.queue.writeBuffer(a, 0, data);
  device.queue.writeBuffer(b, 0, data);

  return { a, b, count };
}