import type { RenderPassNode } from "../graph/render-graph";
import { createFullscreenPipeline, drawFullscreen, textureEntry } from "./fullscreen";
import shaderSource from "../shaders/tonemap.wgsl?raw";

export interface TonemapResources {
  encoder: GPUCommandEncoder;
  colorTexture: GPUTexture;
  bloomTexture: GPUTexture;
  canvasView: GPUTextureView;
}

/**
 * Tonemap Pass：合成场景色与 Bloom，ACES 映射后写入 canvas。
 */
export class TonemapPass implements RenderPassNode {
  readonly name = "tonemap";
  readonly reads = ["litColor", "bloomC"] as const;
  readonly writes = ["canvas"] as const;

  private readonly device: GPUDevice;
  private readonly pipeline: GPURenderPipeline;
  private readonly layout: GPUBindGroupLayout;
  private bindGroup: GPUBindGroup | null = null;
  private lastColor: GPUTexture | null = null;
  private lastBloom: GPUTexture | null = null;
  private resources: TonemapResources | null = null;

  constructor(device: GPUDevice, format: GPUTextureFormat) {
    this.device = device;

    const created = createFullscreenPipeline(device, {
      label: "tonemap",
      fragmentCode: shaderSource,
      format,
      entries: [textureEntry(0), textureEntry(1)],
    });
    this.pipeline = created.pipeline;
    this.layout = created.layout;
  }

  prepare(resources: TonemapResources): void {
    if (this.lastColor !== resources.colorTexture || this.lastBloom !== resources.bloomTexture) {
      this.bindGroup = this.device.createBindGroup({
        label: "tonemap-bind-group",
        layout: this.layout,
        entries: [
          { binding: 0, resource: resources.colorTexture.createView() },
          { binding: 1, resource: resources.bloomTexture.createView() },
        ],
      });
      this.lastColor = resources.colorTexture;
      this.lastBloom = resources.bloomTexture;
    }
    this.resources = resources;
  }

  execute(): void {
    const resources = this.resources;
    if (!resources || !this.bindGroup) {
      throw new Error("TonemapPass.execute() 前必须调用 prepare()");
    }
    drawFullscreen(resources.encoder, this.pipeline, this.bindGroup, resources.canvasView);
  }
}