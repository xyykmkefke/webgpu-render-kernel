import type { RenderPassNode } from "../graph/render-graph";
import { createFullscreenPipeline, drawFullscreen, textureEntry } from "./fullscreen";
import shaderSource from "../shaders/outline.wgsl?raw";

export interface OutlineResources {
  encoder: GPUCommandEncoder;
  sceneTexture: GPUTexture;
  normalTexture: GPUTexture;
  outputView: GPUTextureView;
}

/**
 * 描边 Pass：读取 Normal+Depth，8 邻域法线差异生成轮廓，叠加到场景色后写出。
 */
export class OutlinePass implements RenderPassNode {
  readonly name = "outline";
  readonly reads = ["albedo", "normalDepth"] as const;
  readonly writes = ["litColor"] as const;

  private readonly device: GPUDevice;
  private readonly pipeline: GPURenderPipeline;
  private readonly layout: GPUBindGroupLayout;
  private bindGroup: GPUBindGroup | null = null;
  private lastScene: GPUTexture | null = null;
  private lastNormal: GPUTexture | null = null;
  private resources: OutlineResources | null = null;

  constructor(device: GPUDevice, format: GPUTextureFormat) {
    this.device = device;

    const created = createFullscreenPipeline(device, {
      label: "outline",
      fragmentCode: shaderSource,
      format,
      entries: [textureEntry(0), textureEntry(1)],
    });
    this.pipeline = created.pipeline;
    this.layout = created.layout;
  }

  prepare(resources: OutlineResources): void {
    if (this.lastScene !== resources.sceneTexture || this.lastNormal !== resources.normalTexture) {
      this.bindGroup = this.device.createBindGroup({
        label: "outline-bind-group",
        layout: this.layout,
        entries: [
          { binding: 0, resource: resources.sceneTexture.createView() },
          { binding: 1, resource: resources.normalTexture.createView() },
        ],
      });
      this.lastScene = resources.sceneTexture;
      this.lastNormal = resources.normalTexture;
    }
    this.resources = resources;
  }

  execute(): void {
    const resources = this.resources;
    if (!resources || !this.bindGroup) {
      throw new Error("OutlinePass.execute() 前必须调用 prepare()");
    }
    drawFullscreen(resources.encoder, this.pipeline, this.bindGroup, resources.outputView);
  }
}