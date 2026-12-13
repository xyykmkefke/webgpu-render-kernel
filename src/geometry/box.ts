/**
 * 程序化立方体几何：位置 + 法线交错存储，每顶点 6 个 float。
 * 纯数据，不依赖 GPU，便于单测。
 */
export interface BoxGeometry {
  /** 交错顶点数据：position(3) + normal(3)。 */
  vertices: Float32Array<ArrayBuffer>;
  indices: Uint16Array<ArrayBuffer>;
  vertexCount: number;
  indexCount: number;
  /** 每个顶点的 float 数量（position 3 + normal 3）。 */
  floatsPerVertex: number;
}

type Face = {
  normal: readonly [number, number, number];
  corners: ReadonlyArray<readonly [number, number, number]>;
};

function facesFor(h: number): Face[] {
  return [
    {
      normal: [1, 0, 0],
      corners: [
        [h, -h, -h],
        [h, h, -h],
        [h, h, h],
        [h, -h, h],
      ],
    },
    {
      normal: [-1, 0, 0],
      corners: [
        [-h, -h, h],
        [-h, h, h],
        [-h, h, -h],
        [-h, -h, -h],
      ],
    },
    {
      normal: [0, 1, 0],
      corners: [
        [-h, h, -h],
        [-h, h, h],
        [h, h, h],
        [h, h, -h],
      ],
    },
    {
      normal: [0, -1, 0],
      corners: [
        [-h, -h, h],
        [h, -h, h],
        [h, -h, -h],
        [-h, -h, -h],
      ],
    },
    {
      normal: [0, 0, 1],
      corners: [
        [-h, -h, h],
        [h, -h, h],
        [h, h, h],
        [-h, h, h],
      ],
    },
    {
      normal: [0, 0, -1],
      corners: [
        [h, -h, -h],
        [h, h, -h],
        [-h, h, -h],
        [-h, -h, -h],
      ],
    },
  ];
}

export function createBoxGeometry(size = 1): BoxGeometry {
  if (!(size > 0)) {
    throw new Error("size 必须为正数");
  }

  const h = size / 2;
  const floatsPerVertex = 6;
  const faces = facesFor(h);
  const vertexCount = faces.length * 4;
  const vertices = new Float32Array(vertexCount * floatsPerVertex);
  const indices = new Uint16Array(faces.length * 6);

  let vertexOffset = 0;
  let indexOffset = 0;

  for (const face of faces) {
    const base = vertexOffset / floatsPerVertex;
    for (const corner of face.corners) {
      vertices[vertexOffset] = corner[0];
      vertices[vertexOffset + 1] = corner[1];
      vertices[vertexOffset + 2] = corner[2];
      vertices[vertexOffset + 3] = face.normal[0];
      vertices[vertexOffset + 4] = face.normal[1];
      vertices[vertexOffset + 5] = face.normal[2];
      vertexOffset += floatsPerVertex;
    }

    indices[indexOffset] = base;
    indices[indexOffset + 1] = base + 1;
    indices[indexOffset + 2] = base + 2;
    indices[indexOffset + 3] = base;
    indices[indexOffset + 4] = base + 2;
    indices[indexOffset + 5] = base + 3;
    indexOffset += 6;
  }

  return {
    vertices,
    indices,
    vertexCount,
    indexCount: indices.length,
    floatsPerVertex,
  };
}