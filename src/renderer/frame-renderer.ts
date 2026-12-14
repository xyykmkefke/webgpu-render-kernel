import type { WebGPUContext } from "../core/device";
import { RenderGraph } from "../graph/render-graph";
import type { RenderPassNode } from "../graph/render-graph";
import { TransientTexturePool } from "../resource/texture-pool";
import type { TransientTextureDescriptor } from "../resource/texture-pool";
import type { OrbitCamera } from "../scene/orbit-camera";
import type { Scene } from "../scene/scene";
import { GBufferPass } from "../passes/gbuffer-pass";
import { OutlinePass } from "../passes/outline-pass";
import { ParticleSimPass } from "../passes/particle-sim-pass";
import {
  ParticleCullPass,
  ParticleFinalizePass,
} from "../passes/particle-cull-pass";
import { ParticleRenderPass } from "../passes/particle-render-pass";
import {
  BloomBrightPass,
  BloomDownsamplePass,
  BloomUpsamplePass,
} from "../passes/bloom-pass";
import { TonemapPass } from "../passes/tonemap-pass";
import {
  createParticleBuffers,
  DEFAULT_PARTICLE_COUNT,
  DEFAULT_PARTICLE_SPREAD,
  particleScaleFor,
} from "../particles/particle-buffer";
import type { ParticleBuffers } from "../particles/particle-buffer";
import { defaultShaderSources } from "../shaders";
import type { ShaderSources } from "../shaders";
import type { Profiler } from "../profiler/profiler";

const COLOR_FORMAT: GPUTextureFormat = "rgba16float";
const MAX_DELTA_SECONDS = 0.05;
const INDIRECT_BYTES = 16;
const COUNTER_BYTES = 4;
const CAMERA_BYTES = 64;

/**
 * 帧渲染器：粒子 Sim → 剔除 → Finalize → G-Buffer（多实例）→ 描边 → 粒子叠加 → Bloom → Tonemap。
 * 纹理描述符与释放数组均预分配，避免每帧分配触发 GC。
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
  private readonly particlePass: ParticleRenderPass;
  private readonly brightPass: BloomBrightPass;
  private readonly downsamplePass: BloomDownsamplePass;
  private readonly upsamplePass: BloomUpsamplePass;
  private readonly tonemapPass: TonemapPass;

  private readonly particleBuffers: ParticleBuffers;
  private readonly particleSpread: number;
  private readonly simPass: ParticleSimPass;
  private readonly cullPass: ParticleCullPass;
  private readonly finalizePass: ParticleFinalizePass;
  private readonly visibleList: GPUBuffer;
  private readonly counter: GPUBuffer;
  private readonly counterReadback: GPUBuffer;
  private readonly indirect: GPUBuffer;
  private readonly cullCameraBuffer: GPUBuffer;

  private readonly albedoDescriptor: TransientTextureDescriptor;
  private readonly normalDepthDescriptor: TransientTextureDescriptor;
  private readonly litColorDescriptor: TransientTextureDescriptor;
  private readonly bloomADescriptor: TransientTextureDescriptor;
  private readonly bloomBDescriptor: TransientTextureDescriptor;
  private readonly bloomCDescriptor: TransientTextureDescriptor;
  private readonly depthDescriptor: TransientTextureDescriptor;
  private readonly textureReleaseList: GPUTexture[] = [];

  private latestIsA = true;
  private lastTime = 0;
  private simulationTime = 0;
  private pendingCounterRead = false;
  private visibleCount = 0;
  private activeParticleCount = 0;
  private frameCount = 0;
  private accumulatedFrameMs = 0;

  constructor(
    gpu: WebGPUContext,
    camera: OrbitCamera,
    scene: Scene,
    profiler: Profiler | null = null,
    shaderSources: ShaderSources = defaultShaderSources,
    particleCount: number = DEFAULT_PARTICLE_COUNT,
    particleSpread: number = DEFAULT_PARTICLE_SPREAD,
  ) {
    this.gpu = gpu;
    this.camera = camera;
    this.profiler = profiler;
    this.pool = new TransientTexturePool(gpu.device);

    this.particleBuffers = createParticleBuffers(gpu.device, particleCount, particleSpread);
    this.particleSpread = particleSpread;
    this.activeParticleCount = particleCount;
    this.simPass = new ParticleSimPass(gpu.device, shaderSources.particleSim, this.particleBuffers);

    this.visibleList = gpu.device.createBuffer({
      label: "particle-visible-list",
      size: this.particleBuffers.count * 4,
      usage: GPUBufferUsage.STORAGE,
    });
    this.counter = gpu.device.createBuffer({
      label: "particle-counter",
      size: COUNTER_BYTES,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    });
    this.counterReadback = gpu.device.createBuffer({
      label: "particle-counter-readback",
      size: COUNTER_BYTES,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    this.indirect = gpu.device.createBuffer({
      label: "particle-indirect",
      size: INDIRECT_BYTES,
      usage: GPUBufferUsage.INDIRECT | GPUBufferUsage.STORAGE,
    });
    this.cullCameraBuffer = gpu.device.createBuffer({
      label: "particle-cull-camera",
      size: CAMERA_BYTES,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    this.cullPass = new ParticleCullPass(
      gpu.device,
      shaderSources.particleCull,
      this.particleBuffers,
      this.visibleList,
      this.counter,
      this.cullCameraBuffer,
    );
    this.finalizePass = new ParticleFinalizePass(
      gpu.device,
      shaderSources.particleFinalize,
      this.counter,
      this.indirect,
    );

    this.gbufferPass = new GBufferPass(gpu.device, scene, shaderSources.gbuffer);
    this.outlinePass = new OutlinePass(gpu.device, COLOR_FORMAT, shaderSources.outline);
    this.particlePass = new ParticleRenderPass(
      gpu.device,
      COLOR_FORMAT,
      shaderSources.particleRender,
      this.particleBuffers,
      this.visibleList,
      this.indirect,
      particleScaleFor(particleCount),
    );
    this.brightPass = new BloomBrightPass(gpu.device, shaderSources.bloom);
    this.downsamplePass = new BloomDownsamplePass(gpu.device, shaderSources.bloom);
    this.upsamplePass = new BloomUpsamplePass(gpu.device, shaderSources.bloom);
    this.tonemapPass = new TonemapPass(gpu.device, gpu.format, shaderSources.tonemap);

    this.graph
      .add(this.gbufferPass)
      .add(this.outlinePass)
      .add(this.particlePass)
      .add(this.brightPass)
      .add(this.downsamplePass)
      .add(this.upsamplePass)
      .add(this.tonemapPass);
    this.orderedPasses = this.graph.compile();

    const colorUsage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING;
    const colorDescriptor = (): TransientTextureDescriptor => ({
      width: 1,
      height: 1,
      format: COLOR_FORMAT,
      usage: colorUsage,
    });

    this.albedoDescriptor = colorDescriptor();
    this.normalDepthDescriptor = colorDescriptor();
    this.litColorDescriptor = colorDescriptor();
    this.bloomADescriptor = colorDescriptor();
    this.bloomBDescriptor = colorDescriptor();
    this.bloomCDescriptor = colorDescriptor();
    this.depthDescriptor = {
      width: 1,
      height: 1,
      format: "depth24plus",
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    };
  }

  render(): void {
    const { device, gpuContext, canvas } = this.gpu;

    const now = performance.now();
    const dt = this.lastTime === 0
      ? 1 / 60
      : Math.min((now - this.lastTime) / 1000, MAX_DELTA_SECONDS);
    this.lastTime = now;
    this.simulationTime += dt;

    this.accumulatedFrameMs += dt * 1000;
    this.frameCount += 1;
    if (this.frameCount >= 60) {
      const average = this.accumulatedFrameMs / this.frameCount;
      this.frameCount = 0;
      this.accumulatedFrameMs = 0;
      if (average > 20 && this.activeParticleCount > 1000) {
        this.activeParticleCount = Math.max(
          1000,
          Math.floor(this.activeParticleCount * 0.85),
        );
      } else if (
        average < 14 &&
        this.activeParticleCount < this.particleBuffers.count
      ) {
        this.activeParticleCount = Math.min(
          this.particleBuffers.count,
          Math.floor(this.activeParticleCount * 1.05),
        );
      }
    }

    const width = Math.max(2, Math.floor(canvas.width));
    const height = Math.max(2, Math.floor(canvas.height));
    const halfWidth = Math.max(1, Math.floor(width / 2));
    const halfHeight = Math.max(1, Math.floor(height / 2));
    const quarterWidth = Math.max(1, Math.floor(width / 4));
    const quarterHeight = Math.max(1, Math.floor(height / 4));

    this.albedoDescriptor.width = width;
    this.albedoDescriptor.height = height;
    this.normalDepthDescriptor.width = width;
    this.normalDepthDescriptor.height = height;
    this.litColorDescriptor.width = width;
    this.litColorDescriptor.height = height;
    this.bloomADescriptor.width = halfWidth;
    this.bloomADescriptor.height = halfHeight;
    this.bloomBDescriptor.width = quarterWidth;
    this.bloomBDescriptor.height = quarterHeight;
    this.bloomCDescriptor.width = halfWidth;
    this.bloomCDescriptor.height = halfHeight;
    this.depthDescriptor.width = width;
    this.depthDescriptor.height = height;

    const albedo = this.pool.acquire(this.albedoDescriptor);
    const normalDepth = this.pool.acquire(this.normalDepthDescriptor);
    const litColor = this.pool.acquire(this.litColorDescriptor);
    const bloomA = this.pool.acquire(this.bloomADescriptor);
    const bloomB = this.pool.acquire(this.bloomBDescriptor);
    const bloomC = this.pool.acquire(this.bloomCDescriptor);
    const depth = this.pool.acquire(this.depthDescriptor);

    const canvasView = gpuContext.getCurrentTexture().createView();
    const encoder = device.createCommandEncoder({ label: "frame-encoder" });

    device.queue.writeBuffer(this.cullCameraBuffer, 0, this.camera.viewProjection);

    this.profiler?.beginPass(encoder, "particle-sim");
    this.simPass.execute(
      encoder,
      this.latestIsA,
      dt,
      this.simulationTime,
      this.particleSpread,
      this.activeParticleCount,
    );
    this.profiler?.endPass(encoder, "particle-sim");
    this.latestIsA = !this.latestIsA;

    encoder.clearBuffer(this.counter, 0, COUNTER_BYTES);
    this.profiler?.beginPass(encoder, "particle-cull");
    this.cullPass.execute(encoder, this.latestIsA, this.activeParticleCount);
    this.finalizePass.execute(encoder);
    if (!this.pendingCounterRead) {
      encoder.copyBufferToBuffer(this.counter, 0, this.counterReadback, 0, COUNTER_BYTES);
    }
    this.profiler?.endPass(encoder, "particle-cull");

    const particleBuffer = this.latestIsA ? this.particleBuffers.a : this.particleBuffers.b;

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

    this.particlePass.setCamera(
      this.camera.viewProjection,
      this.camera.right,
      this.camera.up,
    );
    this.particlePass.prepare({
      encoder,
      particles: particleBuffer,
      targetView: litColor.createView(),
      depthView: depth.createView(),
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

    this.readVisibleCount();
    this.profiler?.setParticleCounts(this.visibleCount, this.particleBuffers.count);

    this.textureReleaseList.length = 0;
    this.textureReleaseList.push(albedo, normalDepth, litColor, bloomA, bloomB, bloomC, depth);
    for (const texture of this.textureReleaseList) {
      this.pool.release(texture);
    }
    const leaked = this.pool.endFrame();
    if (leaked > 0) {
      console.warn(`[FrameRenderer] 纹理泄漏 ${leaked} 个`);
    }
  }

  private readVisibleCount(): void {
    if (this.pendingCounterRead) {
      return;
    }
    this.pendingCounterRead = true;
    void this.counterReadback
      .mapAsync(GPUMapMode.READ)
      .then(() => {
        const data = new Uint32Array(this.counterReadback.getMappedRange().slice(0));
        this.counterReadback.unmap();
        this.visibleCount = data[0] ?? 0;
      })
      .catch(() => {
        // 回读失败时保留上一次有效值。
      })
      .finally(() => {
        this.pendingCounterRead = false;
      });
  }

  destroy(): void {
    this.pool.destroyAll();
    this.gbufferPass.destroy();
    this.simPass.destroy();
    this.particlePass.destroy();
    this.particleBuffers.a.destroy();
    this.particleBuffers.b.destroy();
    this.visibleList.destroy();
    this.counter.destroy();
    this.counterReadback.destroy();
    this.indirect.destroy();
    this.cullCameraBuffer.destroy();
  }
}