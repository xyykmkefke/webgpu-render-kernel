import { mat4 } from "wgpu-matrix";
import { describe, expect, it } from "vitest";
import { extractFrustumPlanes } from "../src/particles/frustum";

function inside(planes: Float32Array, point: readonly [number, number, number]): boolean {
  for (let index = 0; index < 6; index += 1) {
    const offset = index * 4;
    const distance =
      planes[offset] * point[0] +
      planes[offset + 1] * point[1] +
      planes[offset + 2] * point[2] +
      planes[offset + 3];
    if (distance < 0) {
      return false;
    }
  }
  return true;
}

describe("extractFrustumPlanes（真实透视矩阵）", () => {
  const view = mat4.lookAt([0, 0, 4], [0, 0, 0], [0, 1, 0]);
  const projection = mat4.perspective(Math.PI / 4, 1, 0.1, 100);
  const viewProjection = mat4.multiply(projection, view);
  const planes = new Float32Array(24);
  extractFrustumPlanes(viewProjection, planes);

  it("相机前方原点在视锥内", () => {
    expect(inside(planes, [0, 0, 0])).toBe(true);
  });

  it("相机后方（z=10）在视锥外", () => {
    expect(inside(planes, [0, 0, 10])).toBe(false);
  });

  it("侧方（x=10）在视锥外", () => {
    expect(inside(planes, [10, 0, 0])).toBe(false);
  });

  it("近处侧方（x=10, z=3）在视锥外", () => {
    expect(inside(planes, [10, 0, 3])).toBe(false);
  });
});