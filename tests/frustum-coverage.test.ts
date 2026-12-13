import { mat4 } from "wgpu-matrix";
import { describe, expect, it } from "vitest";
import { extractFrustumPlanes } from "../src/particles/frustum";
import { createParticleData } from "../src/particles/particle-buffer";

function visibleCount(planes: Float32Array, data: Float32Array): number {
  let visible = 0;
  for (let index = 0; index < data.length; index += 8) {
    let inside = true;
    for (let plane = 0; plane < 6; plane += 1) {
      const offset = plane * 4;
      const distance =
        planes[offset] * data[index] +
        planes[offset + 1] * data[index + 1] +
        planes[offset + 2] * data[index + 2] +
        planes[offset + 3];
      if (distance < -0.06) {
        inside = false;
        break;
      }
    }
    if (inside) {
      visible += 1;
    }
  }
  return visible;
}

describe("CPU 视锥剔除黄金标准", () => {
  it("默认相机与 spread=6 下应有明显剔除", () => {
    const view = mat4.lookAt([2.449, 2, 2.449], [0, 0, 0], [0, 1, 0]);
    const projection = mat4.perspective(Math.PI / 4, 1.6, 0.1, 100);
    const viewProjection = mat4.multiply(projection, view);

    const planes = new Float32Array(24);
    extractFrustumPlanes(viewProjection, planes);

    const data = createParticleData(50000, 6);
    const visible = visibleCount(planes, data);
    const ratio = visible / 50000;

    // eslint-disable-next-line no-console
    console.log(`CPU visible ${visible} / 50000 (${(ratio * 100).toFixed(1)}%)`);

    expect(visible).toBeLessThan(50000);
  });
});