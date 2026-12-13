/**
 * CPU 帧时间统计：对相邻 rAF 时间戳做指数滑动平均，并据此换算 FPS。
 * 异常间隔（<=0 或 >1000ms，例如切后台）不参与平滑。
 */
const SMOOTHING = 0.1;
const MAX_SANE_DELTA_MS = 1000;

export class FrameStats {
  private lastTimestamp = 0;
  private hasTimestamp = false;
  private smoothedFrameMs = 16.67;
  private hasSample = false;

  sample(now: number): void {
    if (this.hasTimestamp) {
      const delta = now - this.lastTimestamp;
      if (delta > 0 && delta <= MAX_SANE_DELTA_MS) {
        this.smoothedFrameMs = this.hasSample
          ? this.smoothedFrameMs * (1 - SMOOTHING) + delta * SMOOTHING
          : delta;
        this.hasSample = true;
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

  reset(): void {
    this.lastTimestamp = 0;
    this.hasTimestamp = false;
    this.smoothedFrameMs = 16.67;
    this.hasSample = false;
  }
}