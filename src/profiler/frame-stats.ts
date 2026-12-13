/**
 * CPU 帧时间统计：对相邻 rAF 时间戳做指数滑动平均，并保留最近 N 帧计算 P50/P95。
 * 异常间隔（<=0 或 >1000ms，例如切后台）不参与平滑与统计。
 */
const SMOOTHING = 0.1;
const MAX_SANE_DELTA_MS = 1000;
const DEFAULT_WINDOW = 120;

export class FrameStats {
  private lastTimestamp = 0;
  private hasTimestamp = false;
  private smoothedFrameMs = 16.67;
  private hasSample = false;
  private readonly window: number[] = [];
  private readonly windowSize: number;

  constructor(windowSize = DEFAULT_WINDOW) {
    this.windowSize = windowSize;
  }

  sample(now: number): void {
    if (this.hasTimestamp) {
      const delta = now - this.lastTimestamp;
      if (delta > 0 && delta <= MAX_SANE_DELTA_MS) {
        this.smoothedFrameMs = this.hasSample
          ? this.smoothedFrameMs * (1 - SMOOTHING) + delta * SMOOTHING
          : delta;
        this.hasSample = true;
        this.window.push(delta);
        if (this.window.length > this.windowSize) {
          this.window.shift();
        }
      }
    }
    this.lastTimestamp = now;
    this.hasTimestamp = true;
  }

  get cpuMs(): number {
    return this.smoothedFrameMs;
  }

  get fps(): number {
    return this.hasSample ? 1000 / this.smoothedFrameMs : 0;
  }

  get cpuP50(): number {
    return this.percentile(0.5);
  }

  get cpuP95(): number {
    return this.percentile(0.95);
  }

  get cpuMax(): number {
    return this.window.length === 0 ? 0 : Math.max(...this.window);
  }

  reset(): void {
    this.lastTimestamp = 0;
    this.hasTimestamp = false;
    this.smoothedFrameMs = 16.67;
    this.hasSample = false;
    this.window.length = 0;
  }

  private percentile(ratio: number): number {
    if (this.window.length === 0) {
      return 0;
    }
    const sorted = [...this.window].sort((a, b) => a - b);
    const index = Math.min(sorted.length - 1, Math.floor(sorted.length * ratio));
    return sorted[index];
  }
}