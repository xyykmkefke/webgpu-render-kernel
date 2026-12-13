import type { RenderPassNode } from "../graph/render-graph";
import { createFullscreenPipeline, drawFullscreen, textureEntry } from "./fullscreen";

const BLOOM_FORMAT: GPUTextureFormat = "rgba16float";

function createBloomPipeline(
  device: GPUDevice,
  label: string,
  entryPoint: string,
  shaderSource: string,
): { pipeline: GPURenderPipeline; layout: GPUBindGroupLayout } {
  return createFullscreenPipeline(device, {
    label,
    entryPoint,
    fragmentCode: shaderSource,
    format: BLOOM_FORMAT,
    entries: [textureEntry(0), textureEntry(1)],
  });
}

function createBloomBindGroup(
  device: GPUDevice,
  layout: GPUBindGroupLayout,
  first: GPUTexture,
  second: GPUTexture,
): GPUBindGroup {
  return device.createBindGroup({
    layout,
    entries: [
      { binding: 0, resource: first.createView() },
      { binding: 1, resource: second.createView() },
    ],
  });
}

export interface BloomSourceResources {
  encoder: GPUCommandEncoder;
  sourceTexture: GPUTexture;
  outputView: GPUTextureView;
}

export interface BloomUpsampleResources {
  encoder: GPUCommandEncoder;
  lowTexture: GPUTexture;
  highTexture: GPUTexture;
  outputView: GPUTextureView;
}

/** Bright Pass：按亮度阈值提取高光，写入半分辨率纹理。 */
export class BloomBrightPass implements RenderPassNode {
  readonly name = "bloom-bright";
  readonly reads = ["litColor"] as const;
  readonly writes = ["bloomA"] as const;

  private readonly device: GPUDevice;
  private readonly pipeline: GPURenderPipeline;
  private readonly layout: GPUBindGroupLayout;
  private bindGroup: GPUBindGroup | null = null;
  private lastSource: GPUTexture | null = null;
  private resources: BloomSourceResources | null = null;

  constructor(device: GPUDevice, shaderSource: string) {
    this.device = device;
    const created = createBloomPipeline(device, "bloom-bright", "bright", shaderSource);
    this.pipeline = created.pipeline;
    this.layout = created.layout;
  }

  prepare(resources: BloomSourceResources): void {
    if (this.lastSource !== resources.sourceTexture) {
      this.bindGroup = createBloomBindGroup(
        this.device,
        this.layout,
        resources.sourceTexture,
        resources.sourceTexture,
      );
      this.lastSource = resources.sourceTexture;
    }
    this.resources = resources;
  }

  execute(): void {
    const resources = this.resources;
    if (!resources || !this.bindGroup) {
      throw new Error("BloomBrightPass.execute() 前必须调用 prepare()");
    }
    drawFullscreen(resources.encoder, this.pipeline, this.bindGroup, resources.outputView);
  }
}

/** Downsample Pass：Kawase 4-tap 降采样到 1/4 分辨率。 */
export class BloomDownsamplePass implements RenderPassNode {
  readonly name = "bloom-downsample";
  readonly reads = ["bloomA"] as const;
  readonly writes = ["bloomB"] as const;

  private readonly device: GPUDevice;
  private readonly pipeline: GPURenderPipeline;
  private readonly layout: GPUBindGroupLayout;
  private bindGroup: GPUBindGroup | null = null;
  private lastSource: GPUTexture | null = null;
  private resources: BloomSourceResources | null = null;

  constructor(device: GPUDevice, shaderSource: string) {
    this.device = device;
    const created = createBloomPipeline(device, "bloom-downsample", "downsample", shaderSource);
    this.pipeline = created.pipeline;
    this.layout = created.layout;
  }

  prepare(resources: BloomSourceResources): void {
    if (this.lastSource !== resources.sourceTexture) {
      this.bindGroup = createBloomBindGroup(
        this.device,
        this.layout,
        resources.sourceTexture,
        resources.sourceTexture,
      );
      this.lastSource = resources.sourceTexture;
    }
    this.resources = resources;
  }

  execute(): void {
    const resources = this.resources;
    if (!resources || !this.bindGroup) {
      throw new Error("BloomDownsamplePass.execute() 前必须调用 prepare()");
    }
    drawFullscreen(resources.encoder, this.pipeline, this.bindGroup, resources.outputView);
  }
}

/** Upsample Pass：Kawase 4-tap 上采样并叠加同分辨率高光。 */
export class BloomUpsamplePass implements RenderPassNode {
  readonly name = "bloom-upsample";
  readonly reads = ["bloomA", "bloomB"] as const;
  readonly writes = ["bloomC"] as const;

  private readonly device: GPUDevice;
  private readonly pipeline: GPURenderPipeline;
  private readonly layout: GPUBindGroupLayout;
  private bindGroup: GPUBindGroup | null = null;
  private lastLow: GPUTexture | null = null;
  private lastHigh: GPUTexture | null = null;
  private resources: BloomUpsampleResources | null = null;

  constructor(device: GPUDevice, shaderSource: string) {
    this.device = device;
    const created = createBloomPipeline(device, "bloom-upsample", "upsample", shaderSource);
    this.pipeline = created.pipeline;
    this.layout = created.layout;
  }

  prepare(resources: BloomUpsampleResources): void {
    if (this.lastLow !== resources.lowTexture || this.lastHigh !== resources.highTexture) {
      this.bindGroup = createBloomBindGroup(
        this.device,
        this.layout,
        resources.lowTexture,
        resources.highTexture,
      );
      this.lastLow = resources.lowTexture;
      this.lastHigh = resources.highTexture;
    }
    this.resources = resources;
  }

  execute(): void {
    const resources = this.resources;
    if (!resources || !this.bindGroup) {
      throw new Error("BloomUpsamplePass.execute() 前必须调用 prepare()");
    }
    drawFullscreen(resources.encoder, this.pipeline, this.bindGroup, resources.outputView);
  }
}