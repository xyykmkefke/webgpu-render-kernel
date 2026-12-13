import type { ParticleBuffers } from "../particles/particle-buffer";

const WORKGROUP_SIZE = 64;
const SIM_PARAMS_FLOATS = 4;

/**
 * 粒子 Sim Pass：compute 更新流场、生命周期与重生，结果写入 ping-pong 另一侧缓冲。
 */
export class ParticleSimPass {
  private readonly device: GPUDevice;
  private readonly pipeline: GPUComputePipeline;
  private readonly paramsBuffer: GPUBuffer;
  private readonly bindGroupAb: GPUBindGroup;
  private readonly bindGroupBa: GPUBindGroup;
  private readonly paramsData = new Float32Array(SIM_PARAMS_FLOATS);
  private readonly workgroupCount: number;

  constructor(device: GPUDevice, shaderSource: string, buffers: ParticleBuffers) {
    this.device = device;
    this.workgroupCount = Math.ceil(buffers.count / WORKGROUP_SIZE);

    const module = device.createShaderModule({ label: "particle-sim", code: shaderSource });

    const bindGroupLayout = device.createBindGroupLayout({
      label: "particle-sim-layout",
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
          buffer: { type: "uniform" },
        },
      ],
    });

    this.pipeline = device.createComputePipeline({
      label: "particle-sim-pipeline",
      layout: device.createPipelineLayout({ bindGroupLayouts: [bindGroupLayout] }),
      compute: { module, entryPoint: "update" },
    });

    this.paramsBuffer = device.createBuffer({
      label: "particle-sim-params",
      size: SIM_PARAMS_FLOATS * 4,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    const createBindGroup = (input: GPUBuffer, output: GPUBuffer): GPUBindGroup =>
      device.createBindGroup({
        layout: bindGroupLayout,
        entries: [
          { binding: 0, resource: { buffer: input } },
          { binding: 1, resource: { buffer: output } },
          { binding: 2, resource: { buffer: this.paramsBuffer } },
        ],
      });

    this.bindGroupAb = createBindGroup(buffers.a, buffers.b);
    this.bindGroupBa = createBindGroup(buffers.b, buffers.a);
  }

  execute(
    encoder: GPUCommandEncoder,
    inputIsA: boolean,
    dt: number,
    time: number,
    spread: number,
  ): void {
    this.paramsData[0] = dt;
    this.paramsData[1] = time;
    this.paramsData[2] = spread;
    this.device.queue.writeBuffer(this.paramsBuffer, 0, this.paramsData);

    const pass = encoder.beginComputePass({ label: "particle-sim" });
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, inputIsA ? this.bindGroupAb : this.bindGroupBa);
    pass.dispatchWorkgroups(this.workgroupCount);
    pass.end();
  }

  destroy(): void {
    this.paramsBuffer.destroy();
  }
}