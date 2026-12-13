import { describe, expect, it } from "vitest";
import {
  DEFAULT_PARTICLE_COUNT,
  particleScaleFor,
  resolveParticleCount,
} from "../src/particles/particle-buffer";

describe("resolveParticleCount", () => {
  it("无参数时返回默认值", () => {
    expect(resolveParticleCount("")).toBe(DEFAULT_PARTICLE_COUNT);
    expect(resolveParticleCount("?foo=1")).toBe(DEFAULT_PARTICLE_COUNT);
  });

  it("解析合法挡位", () => {
    expect(resolveParticleCount("?particles=100000")).toBe(100000);
    expect(resolveParticleCount("?particles=500000")).toBe(500000);
  });

  it("非法或超限时收敛", () => {
    expect(resolveParticleCount("?particles=abc")).toBe(DEFAULT_PARTICLE_COUNT);
    expect(resolveParticleCount("?particles=0")).toBe(DEFAULT_PARTICLE_COUNT);
    expect(resolveParticleCount("?particles=9999999")).toBe(500000);
  });
});

describe("particleScaleFor", () => {
  it("按粒子数分档缩小 billboard", () => {
    expect(particleScaleFor(10000)).toBe(1);
    expect(particleScaleFor(100000)).toBeCloseTo(0.55);
    expect(particleScaleFor(500000)).toBeCloseTo(0.35);
  });
});