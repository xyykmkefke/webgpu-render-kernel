import { describe, expect, it } from "vitest";
import { UniformRingAllocator } from "../src/resource/uniform-ring";

describe("UniformRingAllocator", () => {
  it("首次分配从 0 开始", () => {
    const allocator = new UniformRingAllocator({ capacityBytes: 4096 });

    expect(allocator.allocate(64)).toBe(0);
  });

  it("按 256 字节对齐推进游标", () => {
    const allocator = new UniformRingAllocator({ capacityBytes: 4096 });

    expect(allocator.allocate(100)).toBe(0);
    expect(allocator.allocate(100)).toBe(256);
    expect(allocator.stats.usedBytes).toBe(512);
  });

  it("容量不足时抛错", () => {
    const allocator = new UniformRingAllocator({ capacityBytes: 256 });

    allocator.allocate(256);
    expect(() => allocator.allocate(256)).toThrow("容量不足");
  });

  it("reset 后从头分配并保留峰值", () => {
    const allocator = new UniformRingAllocator({ capacityBytes: 4096 });

    allocator.allocate(1024);
    allocator.reset();

    expect(allocator.stats.usedBytes).toBe(0);
    expect(allocator.stats.peakBytes).toBe(1024);
    expect(allocator.allocate(64)).toBe(0);
  });

  it("非法参数抛错", () => {
    expect(() => new UniformRingAllocator({ capacityBytes: 0 })).toThrow("capacityBytes");
    const allocator = new UniformRingAllocator({ capacityBytes: 4096 });
    expect(() => allocator.allocate(0)).toThrow("sizeBytes");
    expect(() => allocator.allocate(1.5)).toThrow("sizeBytes");
  });
});