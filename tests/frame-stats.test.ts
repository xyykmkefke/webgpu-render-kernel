import { describe, expect, it } from "vitest";
import { FrameStats } from "../src/profiler/frame-stats";

describe("FrameStats", () => {
  it("首帧不产生 FPS", () => {
    const stats = new FrameStats();

    stats.sample(1000);

    expect(stats.fps).toBe(0);
    expect(stats.cpuMs).toBe(16.67);
  });

  it("按 16.67ms 间隔得到约 60 FPS", () => {
    const stats = new FrameStats();

    stats.sample(1000);
    stats.sample(1016.6667);

    expect(stats.cpuMs).toBeCloseTo(16.6667, 3);
    expect(stats.fps).toBeCloseTo(60, 1);
  });

  it("指数平滑后趋近稳定帧时间", () => {
    const stats = new FrameStats();

    stats.sample(0);
    let now = 0;
    for (let i = 0; i < 100; i += 1) {
      now += 33.3334;
      stats.sample(now);
    }

    expect(stats.fps).toBeCloseTo(30, 0);
  });

  it("异常长间隔被忽略", () => {
    const stats = new FrameStats();

    stats.sample(1000);
    stats.sample(1016.6667);
    const before = stats.fps;

    stats.sample(5000);

    expect(stats.fps).toBeCloseTo(before, 5);
  });

  it("reset 后回到初始状态", () => {
    const stats = new FrameStats();

    stats.sample(1000);
    stats.sample(1016.6667);
    stats.reset();

    expect(stats.fps).toBe(0);
    expect(stats.cpuMs).toBe(16.67);
  });
});