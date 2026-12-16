import { describe, expect, it } from "vitest";
import { extractGltfPrimitive } from "../src/geometry/gltf";

function buildFixture(): { gltf: Record<string, unknown>; buffer: Uint8Array } {
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const normals = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]);
  const indices = new Uint16Array([0, 1, 2]);

  const buffer = new Uint8Array(72 + 6);
  buffer.set(new Uint8Array(positions.buffer), 0);
  buffer.set(new Uint8Array(normals.buffer), 36);
  buffer.set(new Uint8Array(indices.buffer), 72);

  const gltf: Record<string, unknown> = {
    buffers: [{ uri: "data:application/octet-stream;base64,", byteLength: 78 }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 36, byteLength: 36 },
      { buffer: 0, byteOffset: 72, byteLength: 6 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
      { bufferView: 1, componentType: 5126, count: 3, type: "VEC3" },
      { bufferView: 2, componentType: 5123, count: 3, type: "SCALAR" },
    ],
    meshes: [
      {
        primitives: [
          { attributes: { POSITION: 0, NORMAL: 1 }, indices: 2 },
        ],
      },
    ],
  };

  return { gltf, buffer };
}

describe("extractGltfPrimitive", () => {
  it("提取位置、法线与索引并交错", () => {
    const { gltf, buffer } = buildFixture();
    const geometry = extractGltfPrimitive(gltf as never, buffer);

    expect(geometry.vertexCount).toBe(3);
    expect(geometry.indexCount).toBe(3);
    expect(geometry.floatsPerVertex).toBe(6);
    expect(Array.from(geometry.indices)).toEqual([0, 1, 2]);
    expect(geometry.vertices[0]).toBe(0);
    expect(geometry.vertices[3]).toBe(0);
    expect(geometry.vertices[4]).toBe(0);
    expect(geometry.vertices[5]).toBe(1);
    expect(geometry.vertices[6]).toBe(1);
  });

  it("缺少 POSITION 时抛错", () => {
    const { gltf, buffer } = buildFixture();
    const broken: Record<string, unknown> = {
      ...gltf,
      meshes: [{ primitives: [{ attributes: {}, indices: 2 }] }],
    };

    expect(() => extractGltfPrimitive(broken as never, buffer)).toThrow("POSITION");
  });

  it("缺少 mesh 时抛错", () => {
    const { gltf, buffer } = buildFixture();
    const broken: Record<string, unknown> = { ...gltf, meshes: [] };

    expect(() => extractGltfPrimitive(broken as never, buffer)).toThrow("mesh");
  });

  it("支持 uint32 索引且不截断", () => {
    const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
    const normals = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]);
    const indices = new Uint32Array([0, 1, 2]);

    const buffer = new Uint8Array(72 + 12);
    buffer.set(new Uint8Array(positions.buffer), 0);
    buffer.set(new Uint8Array(normals.buffer), 36);
    buffer.set(new Uint8Array(indices.buffer), 72);

    const gltf: Record<string, unknown> = {
      buffers: [{ uri: "data:application/octet-stream;base64,", byteLength: 84 }],
      bufferViews: [
        { buffer: 0, byteOffset: 0, byteLength: 36 },
        { buffer: 0, byteOffset: 36, byteLength: 36 },
        { buffer: 0, byteOffset: 72, byteLength: 12 },
      ],
      accessors: [
        { bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
        { bufferView: 1, componentType: 5126, count: 3, type: "VEC3" },
        { bufferView: 2, componentType: 5125, count: 3, type: "SCALAR" },
      ],
      meshes: [
        { primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2 }] },
      ],
    };

    const geometry = extractGltfPrimitive(gltf as never, buffer);
    expect(geometry.indices).toBeInstanceOf(Uint32Array);
    expect(Array.from(geometry.indices)).toEqual([0, 1, 2]);
  });
});