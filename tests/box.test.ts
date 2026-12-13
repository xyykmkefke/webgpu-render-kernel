import { describe, expect, it } from "vitest";
import { createBoxGeometry } from "../src/geometry/box";

describe("createBoxGeometry", () => {
  it("生成 24 顶点 / 36 索引", () => {
    const box = createBoxGeometry(2);

    expect(box.vertexCount).toBe(24);
    expect(box.indexCount).toBe(36);
    expect(box.vertices.length).toBe(24 * 6);
    expect(box.indices.length).toBe(36);
  });

  it("所有法线都是单位向量", () => {
    const box = createBoxGeometry(1);

    for (let i = 0; i < box.vertexCount; i += 1) {
      const offset = i * 6;
      const length = Math.hypot(
        box.vertices[offset + 3],
        box.vertices[offset + 4],
        box.vertices[offset + 5],
      );
      expect(length).toBeCloseTo(1, 5);
    }
  });

  it("顶点落在 ±size/2 的立方体内", () => {
    const size = 2;
    const box = createBoxGeometry(size);
    const half = size / 2;

    for (let i = 0; i < box.vertexCount; i += 1) {
      const offset = i * 6;
      for (const value of [
        box.vertices[offset],
        box.vertices[offset + 1],
        box.vertices[offset + 2],
      ]) {
        expect(Math.abs(value)).toBeLessThanOrEqual(half + 1e-5);
      }
    }
  });

  it("索引都在顶点范围内", () => {
    const box = createBoxGeometry(1);

    for (const index of box.indices) {
      expect(index).toBeLessThan(box.vertexCount);
    }
  });

  it("非法尺寸抛错", () => {
    expect(() => createBoxGeometry(0)).toThrow("size");
  });
});