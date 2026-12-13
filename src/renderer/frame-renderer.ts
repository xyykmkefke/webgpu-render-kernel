import type { WebGPUContext } from "../core/device";
import { RenderGraph } from "../graph/render-graph";
import type { RenderPassNode } from "../graph/render-graph";
import { TransientTexturePool } from "../resource/texture-pool";
import type { TransientTextureDescriptor } from "../resource/texture-pool";
import type { OrbitCamera } from "../scene/orbit-camera";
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
import type { GpuMesh } from "./mesh";

const COLOR_FORMAT: GPUTextureFormat = "rgba16float";
const MAX_DELTA_SECONDS = 0.05;
const INDIRECT_BYTES = 16;
const COUNTER_BYTES = 4;
const CAMERA_BYTES = 64;
const DEBUG_PLANE_BYTES = 96;

/**
 * 帧渲染器：粒子 Sim → 剔除 → Finalize → G-Buffer → 描边 → 粒子叠加 → Bloom → Tonemap。
 * 剔除平面在 GPU 侧由 viewProjection 提取，并通过 debug buffer 回读诊断。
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
  private readonly simPass: ParticleSimPass;
  private readonly cullPass: ParticleCullPass;
  private readonly finalizePass: ParticleFinalizePass;
  private readonly visibleList: GPUBuffer;
  private readonly counter: GPUBuffer;
  private readonly counterReadback: GPUBuffer;
  private readonly indirect: GPUBuffer;
  private readonly cullCameraBuffer: GPUBuffer;
  private readonly debugPlaneBuffer: GPUBuffer;
  private readonly debugPlaneReadback: GPUBuffer;

  private latestIsA = true;
  private lastTime = 0;
  private simulationTime = 0;
  private pendingCounterRead = false;
  private pendingDebugRead = false;
  private visibleCount = 0;

  private readonly colorDescriptor: Omit<TransientTextureDescriptor, "width" | "height">;

  constructor(
    gpu: WebGPUContext,
    camera: OrbitCamera,
    mesh: GpuMesh,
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
    this.debugPlaneBuffer = gpu.device.createBuffer({
      label: "particle-debug-planes",
      size: DEBUG_PLANE_BYTES,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    });
    this.debugPlaneReadback = gpu.device.createBuffer({
      label: "particle-debug-planes-readback",
      size: DEBUG_PLANE_BYTES,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });

    this.cullPass = new ParticleCullPass(
      gpu.device,
      shaderSources.particleCull,
      this.particleBuffers,
      this.visibleList,
      this.counter,
      this.cullCameraBuffer,
      this.debugPlaneBuffer,
    );
    this.finalizePass = new ParticleFinalizePass(
      gpu.device,
      shaderSources.particleFinalize,
      this.counter,
      this.indirect,
    );

    this.gbufferPass = new GBufferPass(gpu.device, mesh, shaderSources.gbuffer);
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

    this.colorDescriptor = {
      format: COLOR_FORMAT,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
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

    device.queue.writeBuffer(this.cullCameraBuffer, 0, this.camera.viewProjection);

    this.profiler?.beginPass(encoder, "particle-sim");
    this.simPass.execute(encoder, this.latestIsA, dt, this.simulationTime);
    this.profiler?.endPass(encoder, "particle-sim");
    this.latestIsA = !this.latestIsA;

    encoder.clearBuffer(this.counter, 0, COUNTER_BYTES);
    this.profiler?.beginPass(encoder, "particle-cull");
    this.cullPass.execute(encoder, this.latestIsA);
    this.finalizePass.execute(encoder);
    if (!this.pendingCounterRead) {
      encoder.copyBufferToBuffer(this.counter, 0, this.counterReadback, 0, COUNTER_BYTES);
    }
    if (!this.pendingDebugRead) {
      encoder.copyBufferToBuffer(
        this.debugPlaneBuffer,
        0,
        this.debugPlaneReadback,
        0,
        DEBUG_PLANE_BYTES,
      );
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
    this.readDebugPlanes();
    this.profiler?.setParticleCounts(this.visibleCount, this.particleBuffers.count);

    for (const texture of [albedo, normalDepth, litColor, bloomA, bloomB, bloomC, depth]) {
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

  private readDebugPlanes(): void {
    if (this.pendingDebugRead) {
      return;
    }
    this.pendingDebugRead = true;
    void this.debugPlaneReadback
      .mapAsync(GPUMapMode.READ)
      .then(() => {
        const data = new Float32Array(this.debugPlaneReadback.getMappedRange().slice(0));
        this.debugPlaneReadback.unmap();
        this.profiler?.setPlaneDebug([data[0], data[1], data[2], data[3]]);
      })
      .catch(() => {
        // 忽略回读失败。
      })
      .finally(() => {
        this.pendingDebugRead = false;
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
    this.debugPlaneBuffer.destroy();
    this.debugPlaneReadback.destroy();
  }
}