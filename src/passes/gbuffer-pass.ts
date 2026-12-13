import type { RenderPassNode } from "../graph/render-graph";
import type { GpuMesh } from "../renderer/mesh";

export interface GBufferResources {
  encoder: GPUCommandEncoder;
  albedoView: GPUTextureView;
  normalDepthView: GPUTextureView;
  depthView: GPUTextureView;
}

const CAMERA_FLOATS = 20;
const FLOATS_PER_VERTEX = 6;

/**
 * G-Buffer Pass：一次绘制同时输出 Albedo 与 Normal+Depth 两张离屏纹理。
 * 颜色格式统一 rgba16float，供后续描边 / Bloom / Tonemap 使用。
 */
export class GBufferPass implements RenderPassNode {
  readonly name = "gbuffer";
  readonly reads = ["depth"] as const;
  readonly writes = ["albedo", "normalDepth", "depth"] as const;

  private readonly device: GPUDevice;
  private readonly pipeline: GPURenderPipeline;
  private readonly cameraBuffer: GPUBuffer;
  private readonly bindGroup: GPUBindGroup;
  private readonly mesh: GpuMesh;
  private readonly cameraData = new Float32Array(CAMERA_FLOATS);
  private resources: GBufferResources | null = null;

  constructor(device: GPUDevice, mesh: GpuMesh, shaderSource: string) {
    this.device = device;
    this.mesh = mesh;

    const module = device.createShaderModule({ label: "gbuffer", code: shaderSource });

    const bindGroupLayout = device.createBindGroupLayout({
      label: "gbuffer-camera-layout",
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: "uniform" },
        },
      ],
    });

    this.pipeline = device.createRenderPipeline({
      label: "gbuffer-pipeline",
      layout: device.createPipelineLayout({ bindGroupLayouts: [bindGroupLayout] }),
      vertex: {
        module,
        entryPoint: "vs",
        buffers: [
          {
            arrayStride: FLOATS_PER_VERTEX * 4,
            attributes: [
              { shaderLocation: 0, offset: 0, format: "float32x3" },
              { shaderLocation: 1, offset: 3 * 4, format: "float32x3" },
            ],
          },
        ],
      },
      fragment: {
        module,
        entryPoint: "fs",
        targets: [{ format: "rgba16float" }, { format: "rgba16float" }],
      },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: {
        format: "depth24plus",
        depthWriteEnabled: true,
        depthCompare: "less",
      },
    });

    this.cameraBuffer = device.createBuffer({
      label: "gbuffer-camera",
      size: CAMERA_FLOATS * 4,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    this.bindGroup = device.createBindGroup({
      label: "gbuffer-camera-bind-group",
      layout: bindGroupLayout,
      entries: [{ binding: 0, resource: { buffer: this.cameraBuffer } }],
    });
  }

  prepare(resources: GBufferResources): void {
    this.resources = resources;
  }

  setCamera(viewProjection: Float32Array, eye: Float32Array): void {
    this.cameraData.set(viewProjection, 0);
    this.cameraData.set(eye, 16);
  }

  execute(): void {
    const resources = this.resources;
    if (!resources) {
      throw new Error("GBufferPass.execute() 前必须调用 prepare()");
    }

    this.device.queue.writeBuffer(this.cameraBuffer, 0, this.cameraData);

    const pass = resources.encoder.beginRenderPass({
      label: "gbuffer-pass",
      colorAttachments: [
        {
          view: resources.albedoView,
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: "clear",
          storeOp: "store",
        },
        {
          view: resources.normalDepthView,
          clearValue: { r: 0.5, g: 0.5, b: 1, a: 1 },
          loadOp: "clear",
          storeOp: "store",
        },
      ],
      depthStencilAttachment: {
        view: resources.depthView,
        depthClearValue: 1,
        depthLoadOp: "clear",
        depthStoreOp: "store",
      },
    });

    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.bindGroup);
    pass.setVertexBuffer(0, this.mesh.vertexBuffer);
    pass.setIndexBuffer(this.mesh.indexBuffer, "uint16");
    pass.drawIndexed(this.mesh.indexCount);
    pass.end();
  }

  destroy(): void {
    this.cameraBuffer.destroy();
  }
}