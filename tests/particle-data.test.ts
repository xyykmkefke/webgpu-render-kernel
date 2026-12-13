import { describe, expect, it } from "vitest";
import {
  createParticleData,
  PARTICLE_STRIDE_FLOATS,
} from "../src/particles/particle-buffer";

describe("createParticleData", () => {
  it("长度符合 stride × 粒子数", () => {
    const data = createParticleData(100);
    expect(data.length).toBe(100 * PARTICLE_STRIDE_FLOATS);
  });

  it("初始位置落在半径 1.2 的球内", () => {
    const data = createParticleData(500);
    for (let i = 0; i < 500; i += 1) {
      const offset = i * PARTICLE_STRIDE_FLOATS;
      const length = Math.hypot(
        data[offset],
        data[offset + 1],
        data[offset + 2],
      );
      expect(length).toBeLessThanOrEqual(1.2 + 1e-5);
    }
  });

  it("life 与 seed 在约定范围内", () => {
    const data = createParticleData(200);
    for (let i = 0; i < 200; i += 1) {
      const offset = i * PARTICLE_STRIDE_FLOATS;
      expect(data[offset + 3]).toBeGreaterThan(1);
      expect(data[offset + 3]).toBeLessThan(4);
      expect(data[offset + 7]).toBeGreaterThanOrEqual(0);
      expect(data[offset + 7]).toBeLessThan(1000);
    }
  });

  it("初始速度为零", () => {
    const data = createParticleData(50);
    for (let i = 0; i < 50; i += 1) {
      const offset = i * PARTICLE_STRIDE_FLOATS;
      expect(data[offset + 4]).toBe(0);
      expect(data[offset + 5]).toBe(0);
      expect(data[offset + 6]).toBe(0);
    }
  });
});