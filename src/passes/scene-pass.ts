import type { RenderPassNode } from "../graph/render-graph";
import type { GpuMesh } from "../renderer/mesh";
import shaderSource from "../shaders/basic.wgsl?raw";

export interface ScenePassResources {
  encoder: GPUCommandEncoder;
  colorView: GPUTextureView;
  depthView: GPUTextureView;
}

const CAMERA_FLOATS = 20; // mat4(16) + eye(3) + pad(1)

/**
 * 场景 Pass：绘制网格并写入颜色 / 深度附件。
 * 资源由调用方每帧 prepare()；cameras 数据通过显式 bind group 传递。
 */
export class ScenePass implements RenderPassNode {
  readonly name = "scene";
  readonly reads = ["hdr", "depth"] as const;
  readonly writes = ["hdr"] as const;

  private readonly device: GPUDevice;
  private readonly pipeline: GPURenderPipeline;
  private readonly cameraBuffer: GPUBuffer;
  private readonly bindGroup: GPUBindGroup;
  private readonly mesh: GpuMesh;
  private readonly cameraData = new Float32Array(CAMERA_FLOATS);

  private resources: ScenePassResources | null = null;

  constructor(device: GPUDevice, format: GPUTextureFormat, mesh: GpuMesh) {
    this.device = device;
    this.mesh = mesh;

    const module = device.createShaderModule({ label: "basic", code: shaderSource });

    const bindGroupLayout = device.createBindGroupLayout({
      label: "scene-camera-layout",
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: "uniform" },
        },
      ],
    });

    const pipelineLayout = device.createPipelineLayout({
      label: "scene-pipeline-layout",
      bindGroupLayouts: [bindGroupLayout],
    });

    this.pipeline = device.createRenderPipeline({
      label: "scene-pipeline",
      layout: pipelineLayout,
      vertex: {
        module,
        entryPoint: "vs",
        buffers: [
          {
            arrayStride: 6 * 4,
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
        targets: [{ format }],
      },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: {
        format: "depth24plus",
        depthWriteEnabled: true,
        depthCompare: "less",
      },
    });

    this.cameraBuffer = device.createBuffer({
      label: "scene-camera",
      size: CAMERA_FLOATS * 4,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    this.bindGroup = device.createBindGroup({
      label: "scene-camera-bind-group",
      layout: bindGroupLayout,
      entries: [{ binding: 0, resource: { buffer: this.cameraBuffer } }],
    });
  }

  prepare(resources: ScenePassResources): void {
    this.resources = resources;
  }

  setCamera(viewProjection: Float32Array, eye: Float32Array): void {
    this.cameraData.set(viewProjection, 0);
    this.cameraData.set(eye, 16);
  }

  execute(): void {
    const resources = this.resources;
    if (!resources) {
      throw new Error("ScenePass.execute() 前必须调用 prepare()");
    }

    this.device.queue.writeBuffer(this.cameraBuffer, 0, this.cameraData);

    const pass = resources.encoder.beginRenderPass({
      label: "scene-pass",
      colorAttachments: [
        {
          view: resources.colorView,
          clearValue: { r: 0.02, g: 0.02, b: 0.035, a: 1 },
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
}