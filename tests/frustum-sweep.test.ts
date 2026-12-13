import { mat4 } from "wgpu-matrix";
import { describe, it } from "vitest";
import { extractFrustumPlanes } from "../src/particles/frustum";

function uniformParticles(count: number, spread: number): Float32Array {
  const data = new Float32Array(count * 8);
  for (let index = 0; index < count; index += 1) {
    const offset = index * 8;
    const radius = 0.4 + Math.random() * Math.max(spread - 0.4, 0.1);
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const sinPhi = Math.sin(phi);
    data[offset] = radius * sinPhi * Math.cos(theta);
    data[offset + 1] = radius * Math.cos(phi);
    data[offset + 2] = radius * sinPhi * Math.sin(theta);
    data[offset + 3] = 1;
  }
  return data;
}

function visibleRatio(spread: number): number {
  const view = mat4.lookAt([2.449, 2, 2.449], [0, 0, 0], [0, 1, 0]);
  const projection = mat4.perspective(Math.PI / 4, 1, 0.1, 100);
  const viewProjection = mat4.multiply(projection, view);
  const planes = new Float32Array(24);
  extractFrustumPlanes(viewProjection, planes);

  const count = 20000;
  const data = uniformParticles(count, spread);
  let visible = 0;

  for (let index = 0; index < count; index += 1) {
    const offset = index * 8;
    let inside = true;
    for (let plane = 0; plane < 6; plane += 1) {
      const planeOffset = plane * 4;
      const distance =
        planes[planeOffset] * data[offset] +
        planes[planeOffset + 1] * data[offset + 1] +
        planes[planeOffset + 2] * data[offset + 2] +
        planes[planeOffset + 3];
      if (distance < -0.06) {
        inside = false;
        break;
      }
    }
    if (inside) {
      visible += 1;
    }
  }

  return visible / count;
}

describe("spread 剔除率扫描（CPU 黄金标准）", () => {
  it("记录不同分布半径下的可见率", () => {
    for (const spread of [2.2, 6, 10, 15]) {
      const ratio = visibleRatio(spread);
      // eslint-disable-next-line no-console
      console.log(`spread=${spread}: visible ${(ratio * 100).toFixed(1)}%`);
    }
  });
});