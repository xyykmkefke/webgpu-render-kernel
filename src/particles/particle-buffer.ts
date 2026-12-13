export const PARTICLE_COUNT = 12000;
export const PARTICLE_STRIDE_FLOATS = 8;
export const PARTICLE_BYTES = PARTICLE_COUNT * PARTICLE_STRIDE_FLOATS * 4;

export interface ParticleBuffers {
  a: GPUBuffer;
  b: GPUBuffer;
  count: number;
}

/**
 * 粒子初始数据：position(3) + life(1) + velocity(3) + seed(1)。
 * 位置分布在半径 1.2 的球体内，life 随机，便于错峰重生。
 */
export function createParticleData(count = PARTICLE_COUNT): Float32Array<ArrayBuffer> {
  const data = new Float32Array(count * PARTICLE_STRIDE_FLOATS);

  for (let index = 0; index < count; index += 1) {
    const offset = index * PARTICLE_STRIDE_FLOATS;
    const radius = Math.cbrt(Math.random()) * 1.2;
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

export function createParticleBuffers(device: GPUDevice): ParticleBuffers {
  const data = createParticleData();
  const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;

  const a = device.createBuffer({ label: "particles-a", size: data.byteLength, usage });
  const b = device.createBuffer({ label: "particles-b", size: data.byteLength, usage });
  device.queue.writeBuffer(a, 0, data);
  device.queue.writeBuffer(b, 0, data);

  return { a, b, count: PARTICLE_COUNT };
}