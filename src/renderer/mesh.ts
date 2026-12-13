import type { BoxGeometry } from "../geometry/box";

export interface GpuMesh {
  vertexBuffer: GPUBuffer;
  indexBuffer: GPUBuffer;
  indexCount: number;
  vertexCount: number;
}

export function uploadGeometry(device: GPUDevice, geometry: BoxGeometry): GpuMesh {
  const vertexBuffer = device.createBuffer({
    label: "box-vertices",
    size: geometry.vertices.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(vertexBuffer, 0, geometry.vertices);

  const indexBuffer = device.createBuffer({
    label: "box-indices",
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