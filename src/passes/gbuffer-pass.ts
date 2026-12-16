import { mat4 } from "wgpu-matrix";
import type { RenderPassNode } from "../graph/render-graph";
import type { GpuMesh } from "../renderer/mesh";
import type { Scene } from "../scene/scene";

export interface GBufferResources {
  encoder: GPUCommandEncoder;
  albedoView: GPUTextureView;
  normalDepthView: GPUTextureView;
  depthView: GPUTextureView;
}

const CAMERA_FLOATS = 20;
const FLOATS_PER_VERTEX = 6;
const MODEL_BYTES = 128;

interface SceneDraw {
  mesh: GpuMesh;
  modelBuffer: GPUBuffer;
  bindGroup: GPUBindGroup;
}

/**
 * G-Buffer Pass：按场景实例逐个绘制，同时输出 Albedo 与 Normal+Depth。
 * 每个实例一个 model uniform（@group(1)），相机在 @group(0) 只绑定一次。
 */
export class GBufferPass implements RenderPassNode {
  readonly name = "gbuffer";
  readonly reads = ["depth"] as const;
  readonly writes = ["albedo", "normalDepth", "depth"] as const;

  private readonly device: GPUDevice;
  private readonly pipeline: GPURenderPipeline;
  private readonly cameraBuffer: GPUBuffer;
  private readonly cameraBindGroup: GPUBindGroup;
  private readonly draws: SceneDraw[];
  private readonly cameraData = new Float32Array(CAMERA_FLOATS);
  private resources: GBufferResources | null = null;

  constructor(device: GPUDevice, scene: Scene, shaderSource: string) {
    this.device = device;

    const module = device.createShaderModule({ label: "gbuffer", code: shaderSource });

    const cameraLayout = device.createBindGroupLayout({
      label: "gbuffer-camera-layout",
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: "uniform" },
        },
      ],
    });

    const modelLayout = device.createBindGroupLayout({
      label: "gbuffer-model-layout",
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX,
          buffer: { type: "uniform" },
        },
      ],
    });

    this.pipeline = device.createRenderPipeline({
      label: "gbuffer-pipeline",
      layout: device.createPipelineLayout({
        bindGroupLayouts: [cameraLayout, modelLayout],
      }),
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

    this.cameraBindGroup = device.createBindGroup({
      label: "gbuffer-camera-bind-group",
      layout: cameraLayout,
      entries: [{ binding: 0, resource: { buffer: this.cameraBuffer } }],
    });

    this.draws = scene.instances.map((instance) => {
      const modelBuffer = device.createBuffer({
        label: "gbuffer-model",
        size: MODEL_BYTES,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      device.queue.writeBuffer(modelBuffer, 0, instance.model);


      const normalMatrix = new Float32Array(mat4.transpose(mat4.inverse(instance.model)));
      const modelData = new Float32Array(32);
      modelData.set(instance.model, 0);
      modelData.set(normalMatrix, 16);
      device.queue.writeBuffer(modelBuffer, 0, modelData);

      const bindGroup = device.createBindGroup({
        label: "gbuffer-model-bind-group",
        layout: modelLayout,
        entries: [{ binding: 0, resource: { buffer: modelBuffer } }],
      });

      return { mesh: instance.mesh, modelBuffer, bindGroup };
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
    pass.setBindGroup(0, this.cameraBindGroup);

    for (const draw of this.draws) {
      pass.setBindGroup(1, draw.bindGroup);
      pass.setVertexBuffer(0, draw.mesh.vertexBuffer);
      pass.setIndexBuffer(draw.mesh.indexBuffer, draw.mesh.indexFormat);
      pass.drawIndexed(draw.mesh.indexCount);
    }

    pass.end();
  }

  destroy(): void {
    this.cameraBuffer.destroy();
    for (const draw of this.draws) {
      draw.modelBuffer.destroy();
    }
  }
}