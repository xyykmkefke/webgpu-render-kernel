import type { ParticleBuffers } from "../particles/particle-buffer";

const WORKGROUP_SIZE = 64;

/**
 * 视锥剔除 Pass：逐粒子测试 6 个平面，可见索引写入 visibleList，
 * 计数写入 counter（atomic）。平面在 GPU 侧由 viewProjection 提取，
 * 并通过 debugPlanes 回读用于诊断。
 */
export class ParticleCullPass {
  private readonly pipeline: GPUComputePipeline;
  private readonly bindGroupA: GPUBindGroup;
  private readonly bindGroupB: GPUBindGroup;
  private readonly workgroupCount: number;

  constructor(
    device: GPUDevice,
    shaderSource: string,
    particles: ParticleBuffers,
    visibleList: GPUBuffer,
    counter: GPUBuffer,
    camera: GPUBuffer,
    debugPlanes: GPUBuffer,
  ) {
    this.workgroupCount = Math.ceil(particles.count / WORKGROUP_SIZE);

    const module = device.createShaderModule({ label: "particle-cull", code: shaderSource });

    const bindGroupLayout = device.createBindGroupLayout({
      label: "particle-cull-layout",
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: "read-only-storage" },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: "storage" },
        },
        {
          binding: 2,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: "storage" },
        },
        {
          binding: 3,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: "uniform" },
        },
        {
          binding: 4,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: "storage" },
        },
      ],
    });

    this.pipeline = device.createComputePipeline({
      label: "particle-cull-pipeline",
      layout: device.createPipelineLayout({ bindGroupLayouts: [bindGroupLayout] }),
      compute: { module, entryPoint: "cull" },
    });

    const createBindGroup = (particleBuffer: GPUBuffer): GPUBindGroup =>
      device.createBindGroup({
        layout: bindGroupLayout,
        entries: [
          { binding: 0, resource: { buffer: particleBuffer } },
          { binding: 1, resource: { buffer: visibleList } },
          { binding: 2, resource: { buffer: counter } },
          { binding: 3, resource: { buffer: camera } },
          { binding: 4, resource: { buffer: debugPlanes } },
        ],
      });

    this.bindGroupA = createBindGroup(particles.a);
    this.bindGroupB = createBindGroup(particles.b);
  }

  execute(encoder: GPUCommandEncoder, inputIsA: boolean): void {
    const pass = encoder.beginComputePass({ label: "particle-cull" });
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, inputIsA ? this.bindGroupA : this.bindGroupB);
    pass.dispatchWorkgroups(this.workgroupCount);
    pass.end();
  }
}

/**
 * Finalize Pass：把 counter 写入单张 indirect args buffer（顶点数 6、实例数 = 可见数）。
 */
export class ParticleFinalizePass {
  private readonly pipeline: GPUComputePipeline;
  private readonly bindGroup: GPUBindGroup;

  constructor(
    device: GPUDevice,
    shaderSource: string,
    counter: GPUBuffer,
    indirect: GPUBuffer,
  ) {
    const module = device.createShaderModule({ label: "particle-finalize", code: shaderSource });

    const bindGroupLayout = device.createBindGroupLayout({
      label: "particle-finalize-layout",
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: "storage" },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: "storage" },
        },
      ],
    });

    this.pipeline = device.createComputePipeline({
      label: "particle-finalize-pipeline",
      layout: device.createPipelineLayout({ bindGroupLayouts: [bindGroupLayout] }),
      compute: { module, entryPoint: "finalize" },
    });

    this.bindGroup = device.createBindGroup({
      layout: bindGroupLayout,
      entries: [
        { binding: 0, resource: { buffer: counter } },
        { binding: 1, resource: { buffer: indirect } },
      ],
    });
  }

  execute(encoder: GPUCommandEncoder): void {
    const pass = encoder.beginComputePass({ label: "particle-finalize" });
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.bindGroup);
    pass.dispatchWorkgroups(1);
    pass.end();
  }
}