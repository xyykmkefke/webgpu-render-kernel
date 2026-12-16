import type { RenderPassNode } from "../graph/render-graph";
import type { ParticleBuffers } from "../particles/particle-buffer";

export interface ParticleRenderResources {
  encoder: GPUCommandEncoder;
  particles: GPUBuffer;
  targetView: GPUTextureView;
  depthView: GPUTextureView;
}

const CAMERA_FLOATS = 24;

/**
 * 粒子渲染 Pass：instanced billboard，可见实例由 visibleList 间接索引，
 * 实例数量来自单张 indirect args buffer，叠加到已有场景色（加法混合）。
 * 复用 G-Buffer 深度做遮挡测试，粒子被立方体遮挡时丢弃。
 */
export class ParticleRenderPass implements RenderPassNode {
  readonly name = "particles";
  // 以 load 读取 litColor 并复用 G-Buffer 深度做遮挡测试，故真实依赖二者。
  readonly reads = ["litColor", "depth"] as const;
  readonly writes = ["litColor"] as const;

  private readonly device: GPUDevice;
  private readonly pipeline: GPURenderPipeline;
  private readonly cameraBuffer: GPUBuffer;
  private readonly bindGroupA: GPUBindGroup;
  private readonly bindGroupB: GPUBindGroup;
  private readonly buffers: ParticleBuffers;
  private readonly indirect: GPUBuffer;
  private readonly cameraData = new Float32Array(CAMERA_FLOATS);
  private resources: ParticleRenderResources | null = null;

  constructor(
    device: GPUDevice,
    format: GPUTextureFormat,
    shaderSource: string,
    buffers: ParticleBuffers,
    visibleList: GPUBuffer,
    indirect: GPUBuffer,
    particleScale = 1,
  ) {
    this.device = device;
    this.buffers = buffers;
    this.indirect = indirect;

    const module = device.createShaderModule({ label: "particle-render", code: shaderSource });

    const bindGroupLayout = device.createBindGroupLayout({
      label: "particle-render-layout",
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX,
          buffer: { type: "read-only-storage" },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.VERTEX,
          buffer: { type: "read-only-storage" },
        },
        {
          binding: 2,
          visibility: GPUShaderStage.VERTEX,
          buffer: { type: "uniform" },
        },
      ],
    });

    this.pipeline = device.createRenderPipeline({
      label: "particle-render-pipeline",
      layout: device.createPipelineLayout({ bindGroupLayouts: [bindGroupLayout] }),
      vertex: {
        module,
        entryPoint: "vs",
        constants: { PARTICLE_SCALE: particleScale },
      },
      fragment: {
        module,
        entryPoint: "fs",
        targets: [
          {
            format,
            blend: {
              color: { srcFactor: "one", dstFactor: "one", operation: "add" },
              alpha: { srcFactor: "one", dstFactor: "one", operation: "add" },
            },
          },
        ],
      },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: {
        format: "depth24plus",
        depthWriteEnabled: false,
        depthCompare: "less",
      },
    });

    this.cameraBuffer = device.createBuffer({
      label: "particle-camera",
      size: CAMERA_FLOATS * 4,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    const createBindGroup = (particles: GPUBuffer): GPUBindGroup =>
      device.createBindGroup({
        layout: bindGroupLayout,
        entries: [
          { binding: 0, resource: { buffer: particles } },
          { binding: 1, resource: { buffer: visibleList } },
          { binding: 2, resource: { buffer: this.cameraBuffer } },
        ],
      });

    this.bindGroupA = createBindGroup(buffers.a);
    this.bindGroupB = createBindGroup(buffers.b);
  }

  setCamera(viewProjection: Float32Array, right: Float32Array, up: Float32Array): void {
    this.cameraData.set(viewProjection, 0);
    this.cameraData.set(right, 16);
    this.cameraData.set(up, 20);
  }

  prepare(resources: ParticleRenderResources): void {
    this.resources = resources;
  }

  execute(): void {
    const resources = this.resources;
    if (!resources) {
      throw new Error("ParticleRenderPass.execute() 前必须调用 prepare()");
    }

    this.device.queue.writeBuffer(this.cameraBuffer, 0, this.cameraData);

    const bindGroup =
      resources.particles === this.buffers.a ? this.bindGroupA : this.bindGroupB;

    const pass = resources.encoder.beginRenderPass({
      label: "particles",
      colorAttachments: [
        {
          view: resources.targetView,
          loadOp: "load",
          storeOp: "store",
        },
      ],
      depthStencilAttachment: {
        view: resources.depthView,
        depthLoadOp: "load",
        depthStoreOp: "store",
      },
    });
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.drawIndirect(this.indirect, 0);
    pass.end();
  }

  destroy(): void {
    this.cameraBuffer.destroy();
  }
}