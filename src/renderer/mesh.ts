/**
 * 通用几何数据：位置 + 法线交错存储，每顶点 6 个 float。
 * BoxGeometry 与 glTF 提取结果都满足此结构。
 */
export interface GeometryData {
  vertices: Float32Array<ArrayBuffer>;
  /** 索引：小模型用 uint16；顶点数或索引值超 65535 时用 uint32。 */
  indices: Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>;
  vertexCount: number;
  indexCount: number;
  floatsPerVertex: number;
}

export interface GpuMesh {
  vertexBuffer: GPUBuffer;
  indexBuffer: GPUBuffer;
  indexCount: number;
  vertexCount: number;
  /** 索引格式：由 indices 类型推断，供 setIndexBuffer 使用。 */
  indexFormat: GPUIndexFormat;
}

export function uploadGeometry(device: GPUDevice, geometry: GeometryData): GpuMesh {
  const vertexBuffer = device.createBuffer({
    label: "geometry-vertices",
    size: geometry.vertices.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(vertexBuffer, 0, geometry.vertices);

  const indexFormat: GPUIndexFormat =
    geometry.indices instanceof Uint32Array ? "uint32" : "uint16";

  const indexBuffer = device.createBuffer({
    label: "geometry-indices",
    size: alignTo4(geometry.indices.byteLength),
    usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(indexBuffer, 0, geometry.indices);

  return {
    vertexBuffer,
    indexBuffer,
    indexCount: geometry.indexCount,
    vertexCount: geometry.vertexCount,
    indexFormat,
  };
}

function alignTo4(bytes: number): number {
  return Math.ceil(bytes / 4) * 4;
}