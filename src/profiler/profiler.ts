import { FrameStats } from "./frame-stats";
import { GpuTimer } from "./gpu-timer";
import { ProfilerOverlay } from "./overlay";
import type { ProfilerSnapshot } from "./overlay";

const PAINT_INTERVAL_MS = 250;

/**
 * 性能面板聚合：CPU 帧时间每帧采样，GPU 逐 Pass 时间异步回读，面板按固定间隔刷新。
 * 渲染循环抛错时通过 reportError() 立即把错误显示在面板上。
 */
export class Profiler {
  private readonly stats = new FrameStats();
  private readonly timer: GpuTimer;
  private readonly overlay: ProfilerOverlay;
  private lastPaint = 0;
  private errorMessage: string | null = null;
  private particleVisible = 0;
  private particleTotal = 0;
  private planeDebug: number[] = [];

  constructor(device: GPUDevice) {
    this.timer = new GpuTimer(device);
    this.overlay = new ProfilerOverlay();
  }

  beginPass(encoder: GPUCommandEncoder, name: string): void {
    this.timer.beginPass(encoder, name);
  }

  endPass(encoder: GPUCommandEncoder, name: string): void {
    this.timer.endPass(encoder, name);
  }

  finish(encoder: GPUCommandEncoder): void {
    this.timer.finish(encoder);
  }

  setParticleCounts(visible: number, total: number): void {
    this.particleVisible = visible;
    this.particleTotal = total;
  }

  setPlaneDebug(values: number[]): void {
    this.planeDebug = values;
  }

  reportError(error: unknown): void {
    this.errorMessage =
      error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    this.overlay.showError(this.errorMessage);
  }

  tick(now: number): void {
    this.stats.sample(now);
    void this.timer.poll();

    if (this.errorMessage) {
      return;
    }

    if (now - this.lastPaint >= PAINT_INTERVAL_MS) {
      this.lastPaint = now;
      const snapshot: ProfilerSnapshot = {
        fps: this.stats.fps,
        cpuMs: this.stats.cpuMs,
        gpuMs: this.timer.ms,
        gpuSupported: this.timer.supported,
        passes: this.timer.passes,
        particleVisible: this.particleVisible,
        particleTotal: this.particleTotal,
        planeDebug: this.planeDebug,
      };
      this.overlay.update(snapshot);
    }
  }

  destroy(): void {
    this.overlay.destroy();
  }
}