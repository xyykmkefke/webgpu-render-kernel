import { describe, expect, it } from "vitest";
import { mat4 } from "wgpu-matrix";

describe("wgpu-matrix 冒烟测试", () => {
  it("单位矩阵乘以平移矩阵得到平移矩阵", () => {
    const identity = mat4.identity();
    const translation = mat4.translation(new Float32Array([1, 2, 3]));

    const result = mat4.multiply(identity, translation);

    expect(result[12]).toBeCloseTo(1);
    expect(result[13]).toBeCloseTo(2);
    expect(result[14]).toBeCloseTo(3);
    expect(result[15]).toBeCloseTo(1);
  });

  it("缩放矩阵对角线元素正确", () => {
    const scale = mat4.scaling(new Float32Array([2, 3, 4]));

    expect(scale[0]).toBeCloseTo(2);
    expect(scale[5]).toBeCloseTo(3);
    expect(scale[10]).toBeCloseTo(4);
    expect(scale[15]).toBeCloseTo(1);
  });
});