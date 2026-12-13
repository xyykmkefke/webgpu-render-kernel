import { describe, expect, it } from "vitest";
import { FRUSTUM_FLOATS, extractFrustumPlanes } from "../src/particles/frustum";

function identity(): Float32Array {
  const matrix = new Float32Array(16);
  matrix[0] = 1;
  matrix[5] = 1;
  matrix[10] = 1;
  matrix[15] = 1;
  return matrix;
}

function dot(plane: Float32Array, offset: number, point: readonly [number, number, number]): number {
  return plane[offset] * point[0] + plane[offset + 1] * point[1] + plane[offset + 2] * point[2] + plane[offset + 3];
}

describe("extractFrustumPlanes", () => {
  it("单位矩阵得到 ±1 立方体的 6 个平面", () => {
    const planes = new Float32Array(FRUSTUM_FLOATS);
    extractFrustumPlanes(identity(), planes);

    expect(planes.length).toBe(24);
    const inside: readonly [number, number, number] = [0, 0, 0.5];
    expect(dot(planes, 0, inside)).toBeGreaterThan(0);
    expect(dot(planes, 4, inside)).toBeGreaterThan(0);
    expect(dot(planes, 8, inside)).toBeGreaterThan(0);
    expect(dot(planes, 12, inside)).toBeGreaterThan(0);
    expect(dot(planes, 16, inside)).toBeGreaterThan(0);
    expect(dot(planes, 20, inside)).toBeGreaterThan(0);
  });

  it("立方体外的点会被某个平面判为外侧", () => {
    const planes = new Float32Array(FRUSTUM_FLOATS);
    extractFrustumPlanes(identity(), planes);

    const outsideRight = dot(planes, 4, [2, 0, 0]);
    const outsideLeft = dot(planes, 0, [-2, 0, 0]);

    expect(outsideRight).toBeLessThan(0);
    expect(outsideLeft).toBeLessThan(0);
  });

  it("立方体内的点在所有平面内侧", () => {
    const planes = new Float32Array(FRUSTUM_FLOATS);
    extractFrustumPlanes(identity(), planes);

    const point: readonly [number, number, number] = [0.5, -0.25, 0.75];
    for (let index = 0; index < 6; index += 1) {
      expect(dot(planes, index * 4, point)).toBeGreaterThanOrEqual(0);
    }
  });

  it("输出长度不足时抛错", () => {
    expect(() => extractFrustumPlanes(identity(), new Float32Array(8))).toThrow("out");
  });
});