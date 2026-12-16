import type { GpuMesh } from "../renderer/mesh";
import { uploadGeometry } from "../renderer/mesh";
import type { GeometryData } from "../renderer/mesh";

const COMPONENT_FLOAT = 5126;
const COMPONENT_USHORT = 5123;
const COMPONENT_UINT = 5125;

interface GltfAccessor {
  bufferView: number;
  componentType: number;
  count: number;
  type: string;
  byteOffset?: number;
}

interface GltfBufferView {
  buffer: number;
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
}

interface GltfPrimitive {
  attributes: Record<string, number>;
  indices?: number;
}

interface GltfJson {
  buffers?: Array<{ uri?: string; byteLength: number }>;
  bufferViews?: GltfBufferView[];
  accessors?: GltfAccessor[];
  meshes?: Array<{ primitives: GltfPrimitive[] }>;
}

function readFloat3(gltf: GltfJson, buffer: Uint8Array, accessorIndex: number): Float32Array<ArrayBuffer> {
  const accessor = gltf.accessors?.[accessorIndex];
  const view = accessor ? gltf.bufferViews?.[accessor.bufferView] : undefined;
  if (!accessor || !view) {
    throw new Error(`glTF accessor ${accessorIndex} 无效`);
  }
  if (accessor.componentType !== COMPONENT_FLOAT || accessor.type !== "VEC3") {
    throw new Error("仅支持 VEC3 float32 属性");
  }

  const base = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const stride = view.byteStride ?? 12;
  const result = new Float32Array(accessor.count * 3);
  const dataView = new DataView(buffer.buffer, buffer.byteOffset);

  for (let index = 0; index < accessor.count; index += 1) {
    const offset = base + index * stride;
    result[index * 3] = dataView.getFloat32(offset, true);
    result[index * 3 + 1] = dataView.getFloat32(offset + 4, true);
    result[index * 3 + 2] = dataView.getFloat32(offset + 8, true);
  }

  return result;
}

function readIndices(
  gltf: GltfJson,
  buffer: Uint8Array,
  accessorIndex: number,
): Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer> {
  const accessor = gltf.accessors?.[accessorIndex];
  const view = accessor ? gltf.bufferViews?.[accessor.bufferView] : undefined;
  if (!accessor || !view) {
    throw new Error(`glTF indices accessor ${accessorIndex} 无效`);
  }

  const base = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const dataView = new DataView(buffer.buffer, buffer.byteOffset);

  if (accessor.componentType === COMPONENT_USHORT) {
    const result = new Uint16Array(accessor.count);
    for (let index = 0; index < accessor.count; index += 1) {
      result[index] = dataView.getUint16(base + index * 2, true);
    }
    return result;
  }
  if (accessor.componentType === COMPONENT_UINT) {
    const result = new Uint32Array(accessor.count);
    for (let index = 0; index < accessor.count; index += 1) {
      result[index] = dataView.getUint32(base + index * 4, true);
    }
    return result;
  }
  throw new Error("仅支持 uint16 / uint32 索引");
}

/**
 * 无索引时生成 0..count-1 的顺序索引。
 * 顶点数 > 65536 时用 uint32，避免 Uint16Array 回绕截断。
 */
function sequentialIndices(
  count: number,
): Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer> {
  const result = count > 65536 ? new Uint32Array(count) : new Uint16Array(count);
  for (let index = 0; index < count; index += 1) {
    result[index] = index;
  }
  return result;
}

/**
 * 从 glTF JSON 与二进制 buffer 提取第一个 primitive，转为交错几何。
 * 仅支持 POSITION / NORMAL / indices，作为最小子集。
 */
export function extractGltfPrimitive(gltf: GltfJson, buffer: Uint8Array): GeometryData {
  const primitive = gltf.meshes?.[0]?.primitives?.[0];
  if (!primitive) {
    throw new Error("glTF 缺少 mesh/primitive");
  }

  const positionIndex = primitive.attributes.POSITION;
  if (positionIndex === undefined) {
    throw new Error("glTF primitive 缺少 POSITION");
  }

  const positions = readFloat3(gltf, buffer, positionIndex);
  const normals =
    primitive.attributes.NORMAL !== undefined
      ? readFloat3(gltf, buffer, primitive.attributes.NORMAL)
      : new Float32Array((positions.length / 3) * 3);

  const vertexCount = positions.length / 3;
  const vertices = new Float32Array(vertexCount * 6);
  for (let index = 0; index < vertexCount; index += 1) {
    vertices[index * 6] = positions[index * 3];
    vertices[index * 6 + 1] = positions[index * 3 + 1];
    vertices[index * 6 + 2] = positions[index * 3 + 2];
    vertices[index * 6 + 3] = normals[index * 3];
    vertices[index * 6 + 4] = normals[index * 3 + 1];
    vertices[index * 6 + 5] = normals[index * 3 + 2];
  }

  const indices =
    primitive.indices !== undefined
      ? readIndices(gltf, buffer, primitive.indices)
      : sequentialIndices(vertexCount);

  return {
    vertices,
    indices,
    vertexCount,
    indexCount: indices.length,
    floatsPerVertex: 6,
  };
}

async function resolveBuffer(uri: string): Promise<Uint8Array> {
  if (uri.startsWith("data:")) {
    const base64 = uri.slice(uri.indexOf(",") + 1);
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  }

  const response = await fetch(uri);
  if (!response.ok) {
    throw new Error(`glTF buffer 加载失败: ${response.status}`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * 加载 glTF 并上传为 GpuMesh（最小子集：单 primitive、内嵌或外部 buffer）。
 */
export async function loadGltfMesh(device: GPUDevice, url: string): Promise<GpuMesh> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`glTF 加载失败: ${response.status}`);
  }
  const gltf = (await response.json()) as GltfJson;
  const bufferUri = gltf.buffers?.[0]?.uri;
  if (!bufferUri) {
    throw new Error("glTF 缺少 buffer uri");
  }
  const buffer = await resolveBuffer(bufferUri);
  return uploadGeometry(device, extractGltfPrimitive(gltf, buffer));
}