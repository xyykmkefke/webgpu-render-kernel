import type { WebGPUContext } from "../core/device";
import { RenderGraph } from "../graph/render-graph";
import { TransientTexturePool } from "../resource/texture-pool";
import type { TransientTextureDescriptor } from "../resource/texture-pool";
import type { OrbitCamera } from "../scene/orbit-camera";
import { ScenePass } from "../passes/scene-pass";
import type { Profiler } from "../profiler/profiler";
import type { GpuMesh } from "./mesh";

/**
 * 帧渲染器：每帧编排「深度获取 → 场景 Pass → 提交」，并复用 RenderGraph 与深度纹理池。
 * 传入 Profiler 时，在 encoder 上包裹 GPU 时间戳。
 */
export class FrameRenderer {
  private readonly gpu: WebGPUContext;
  private readonly camera: OrbitCamera;
  private readonly profiler: Profiler | null;
  private readonly graph = new RenderGraph();
  private readonly scenePass: ScenePass;
  private readonly depthPool: TransientTexturePool;
  private readonly depthDescriptor: TransientTextureDescriptor;

  constructor(
    gpu: WebGPUContext,
    camera: OrbitCamera,
    mesh: GpuMesh,
    profiler: Profiler | null = null,
  ) {
    this.gpu = gpu;
    this.camera = camera;
    this.profiler = profiler;
    this.scenePass = new ScenePass(gpu.device, gpu.format, mesh);
    this.graph.add(this.scenePass);
    this.depthPool = new TransientTexturePool(gpu.device);
    this.depthDescriptor = {
      width: 1,
      height: 1,
      format: "depth24plus" as GPUTextureFormat,
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    };
  }

  render(): void {
    const { device, gpuContext, canvas } = this.gpu;
    const colorView = gpuContext.getCurrentTexture().createView();

    this.depthDescriptor.width = Math.max(1, canvas.width);
    this.depthDescriptor.height = Math.max(1, canvas.height);
    const depth = this.depthPool.acquire(this.depthDescriptor);

    const encoder = device.createCommandEncoder({ label: "frame-encoder" });
    this.profiler?.begin(encoder);
    this.scenePass.prepare({
      encoder,
      colorView,
      depthView: depth.createView(),
    });
    this.scenePass.setCamera(this.camera.viewProjection, this.camera.position);

    this.graph.execute();
    this.profiler?.end(encoder);
    device.queue.submit([encoder.finish()]);

    this.depthPool.release(depth);
    const leaked = this.depthPool.endFrame();
    if (leaked > 0) {
      console.warn(`[FrameRenderer] 深度纹理泄漏 ${leaked} 个`);
    }
  }
}