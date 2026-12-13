import { describe, expect, it } from "vitest";
import { GpuTimer } from "../src/profiler/gpu-timer";

describe("GpuTimer（无 timestamp-query 降级）", () => {
  const device = {
    features: { has: () => false },
  } as unknown as GPUDevice;

  it("标记为不支持且不创建资源", () => {
    const timer = new GpuTimer(device);

    expect(timer.supported).toBe(false);
    expect(timer.ms).toBe(0);
    expect(timer.passes).toEqual([]);
  });

  it("逐 Pass 接口均为空操作且不抛错", async () => {
    const timer = new GpuTimer(device);
    const encoder = {} as GPUCommandEncoder;

    expect(() => timer.beginPass(encoder, "gbuffer")).not.toThrow();
    expect(() => timer.endPass(encoder, "gbuffer")).not.toThrow();
    expect(() => timer.finish(encoder)).not.toThrow();
    await expect(timer.poll()).resolves.toBeUndefined();
    expect(timer.passes).toEqual([]);
  });
});