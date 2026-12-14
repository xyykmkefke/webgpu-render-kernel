import { describe, expect, it } from "vitest";
import { identityMat4, Scene } from "../src/scene/scene";
import type { GpuMesh } from "../src/renderer/mesh";

const fakeMesh = {
  vertexBuffer: {},
  indexBuffer: {},
  indexCount: 36,
  vertexCount: 24,
} as unknown as GpuMesh;

describe("Scene", () => {
  it("add 默认使用单位矩阵", () => {
    const scene = new Scene();
    scene.add(fakeMesh);

    expect(scene.instances).toHaveLength(1);
    expect(Array.from(scene.instances[0].model)).toEqual([
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1,
    ]);
  });

  it("add 可指定 model 矩阵", () => {
    const scene = new Scene();
    const model = new Float32Array(16);
    model[12] = 2;

    scene.add(fakeMesh, model);

    expect(scene.instances[0].model[12]).toBe(2);
  });

  it("clear 清空实例", () => {
    const scene = new Scene();
    scene.add(fakeMesh).add(fakeMesh);

    scene.clear();

    expect(scene.instances).toHaveLength(0);
  });

  it("identityMat4 是列主序单位矩阵", () => {
    const matrix = identityMat4();
    expect(matrix[0]).toBe(1);
    expect(matrix[5]).toBe(1);
    expect(matrix[10]).toBe(1);
    expect(matrix[15]).toBe(1);
    expect(matrix[1]).toBe(0);
  });
});