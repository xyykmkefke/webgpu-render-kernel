import type { WebGPUContext } from "../core/device";
import { RenderGraph } from "../graph/render-graph";
import type { RenderPassNode } from "../graph/render-graph";
import { TransientTexturePool } from "../resource/texture-pool";
import type { TransientTextureDescriptor } from "../resource/texture-pool";
import type { OrbitCamera } from "../scene/orbit-camera";
import { GBufferPass } from "../passes/gbuffer-pass";
import { OutlinePass } from "../passes/outline-pass";
import {
  BloomBrightPass,
  BloomDownsamplePass,
  BloomUpsamplePass,
} from "../passes/bloom-pass";
import { TonemapPass } from "../passes/tonemap-pass";
import { defaultShaderSources } from "../shaders";
import type { ShaderSources } from "../shaders";
import type { Profiler } from "../profiler/profiler";
import type { GpuMesh } from "./mesh";

const COLOR_FORMAT: GPUTextureFormat = "rgba16float";

/**
 * 帧渲染器：G-Buffer → 描边 → Bloom（bright / down / up）→ Tonemap。
 * 所有中间纹理来自 TransientTexturePool，RenderGraph 按读写依赖排序；
 * 每个 Pass 前后打时间戳，供 Profiler 汇总。
 */
export class FrameRenderer {
  private readonly gpu: WebGPUContext;
  private readonly camera: OrbitCamera;
  private readonly profiler: Profiler | null;
  private readonly graph = new RenderGraph();
  private readonly orderedPasses: RenderPassNode[];
  private readonly pool: TransientTexturePool;

  private readonly gbufferPass: GBufferPass;
  private readonly outlinePass: OutlinePass;
  private readonly brightPass: BloomBrightPass;
  private readonly downsamplePass: BloomDownsamplePass;
  private readonly upsamplePass: BloomUpsamplePass;
  private readonly tonemapPass: TonemapPass;

  private readonly colorDescriptor: Omit<TransientTextureDescriptor, "width" | "height">;

  constructor(
    gpu: WebGPUContext,
    camera: OrbitCamera,
    mesh: GpuMesh,
    profiler: Profiler | null = null,
    shaderSources: ShaderSources = defaultShaderSources,
  ) {
    this.gpu = gpu;
    this.camera = camera;
    this.profiler = profiler;
    this.pool = new TransientTexturePool(gpu.device);

    this.gbufferPass = new GBufferPass(gpu.device, mesh, shaderSources.gbuffer);
    this.outlinePass = new OutlinePass(gpu.device, COLOR_FORMAT, shaderSources.outline);
    this.brightPass = new BloomBrightPass(gpu.device, shaderSources.bloom);
    this.downsamplePass = new BloomDownsamplePass(gpu.device, shaderSources.bloom);
    this.upsamplePass = new BloomUpsamplePass(gpu.device, shaderSources.bloom);
    this.tonemapPass = new TonemapPass(gpu.device, gpu.format, shaderSources.tonemap);

    this.graph
      .add(this.gbufferPass)
      .add(this.outlinePass)
      .add(this.brightPass)
      .add(this.downsamplePass)
      .add(this.upsamplePass)
      .add(this.tonemapPass);
    this.orderedPasses = this.graph.compile();

    this.colorDescriptor = {
      format: COLOR_FORMAT,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    };
  }

  render(): void {
    const { device, gpuContext, canvas } = this.gpu;

    const width = Math.max(2, Math.floor(canvas.width));
    const height = Math.max(2, Math.floor(canvas.height));
    const halfWidth = Math.max(1, Math.floor(width / 2));
    const halfHeight = Math.max(1, Math.floor(height / 2));
    const quarterWidth = Math.max(1, Math.floor(width / 4));
    const quarterHeight = Math.max(1, Math.floor(height / 4));

    const albedo = this.pool.acquire({ ...this.colorDescriptor, width, height });
    const normalDepth = this.pool.acquire({ ...this.colorDescriptor, width, height });
    const litColor = this.pool.acquire({ ...this.colorDescriptor, width, height });
    const bloomA = this.pool.acquire({ ...this.colorDescriptor, width: halfWidth, height: halfHeight });
    const bloomB = this.pool.acquire({ ...this.colorDescriptor, width: quarterWidth, height: quarterHeight });
    const bloomC = this.pool.acquire({ ...this.colorDescriptor, width: halfWidth, height: halfHeight });
    const depth = this.pool.acquire({
      width,
      height,
      format: "depth24plus",
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });

    const canvasView = gpuContext.getCurrentTexture().createView();
    const encoder = device.createCommandEncoder({ label: "frame-encoder" });

    this.gbufferPass.prepare({
      encoder,
      albedoView: albedo.createView(),
      normalDepthView: normalDepth.createView(),
      depthView: depth.createView(),
    });
    this.gbufferPass.setCamera(this.camera.viewProjection, this.camera.position);

    this.outlinePass.prepare({
      encoder,
      sceneTexture: albedo,
      normalTexture: normalDepth,
      outputView: litColor.createView(),
    });

    this.brightPass.prepare({
      encoder,
      sourceTexture: litColor,
      outputView: bloomA.createView(),
    });

    this.downsamplePass.prepare({
      encoder,
      sourceTexture: bloomA,
      outputView: bloomB.createView(),
    });

    this.upsamplePass.prepare({
      encoder,
      lowTexture: bloomB,
      highTexture: bloomA,
      outputView: bloomC.createView(),
    });

    this.tonemapPass.prepare({
      encoder,
      colorTexture: litColor,
      bloomTexture: bloomC,
      canvasView,
    });

    for (const pass of this.orderedPasses) {
      this.profiler?.beginPass(encoder, pass.name);
      pass.execute();
      this.profiler?.endPass(encoder, pass.name);
    }
    this.profiler?.finish(encoder);

    device.queue.submit([encoder.finish()]);

    for (const texture of [albedo, normalDepth, litColor, bloomA, bloomB, bloomC, depth]) {
      this.pool.release(texture);
    }
    const leaked = this.pool.endFrame();
    if (leaked > 0) {
      console.warn(`[FrameRenderer] 纹理泄漏 ${leaked} 个`);
    }
  }

  destroy(): void {
    this.pool.destroyAll();
    this.gbufferPass.destroy();
  }
}