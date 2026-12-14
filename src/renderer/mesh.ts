/**
 * 通用几何数据：位置 + 法线交错存储，每顶点 6 个 float。
 * BoxGeometry 与 glTF 提取结果都满足此结构。
 */
export interface GeometryData {
  vertices: Float32Array<ArrayBuffer>;
  indices: Uint16Array<ArrayBuffer>;
  vertexCount: number;
  indexCount: number;
  floatsPerVertex: number;
}

export interface GpuMesh {
  vertexBuffer: GPUBuffer;
  indexBuffer: GPUBuffer;
  indexCount: number;
  vertexCount: number;
}

export function uploadGeometry(device: GPUDevice, geometry: GeometryData): GpuMesh {
  const vertexBuffer = device.createBuffer({
    label: "geometry-vertices",
    size: geometry.vertices.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(vertexBuffer, 0, geometry.vertices);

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
  };
}

function alignTo4(bytes: number): number {
  return Math.ceil(bytes / 4) * 4;
}