import { FrameStats } from "./frame-stats";
import { GpuTimer } from "./gpu-timer";
import { ProfilerOverlay } from "./overlay";
import type { ProfilerSnapshot } from "./overlay";

const PAINT_INTERVAL_MS = 250;

/**
 * 性能面板聚合：CPU 帧时间每帧采样，GPU Pass 时间异步回读，面板按固定间隔刷新。
 * 渲染循环抛错时通过 reportError() 立即把错误显示在面板上，避免静默停在「启动中」。
 */
export class Profiler {
  private readonly stats = new FrameStats();
  private readonly timer: GpuTimer;
  private readonly overlay: ProfilerOverlay;
  private lastPaint = 0;
  private errorMessage: string | null = null;

  constructor(device: GPUDevice) {
    this.timer = new GpuTimer(device);
    this.overlay = new ProfilerOverlay();
  }

  begin(encoder: GPUCommandEncoder): void {
    this.timer.begin(encoder);
  }

  end(encoder: GPUCommandEncoder): void {
    this.timer.end(encoder);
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
      };
      this.overlay.update(snapshot);
    }
  }

  destroy(): void {
    this.overlay.destroy();
  }
}