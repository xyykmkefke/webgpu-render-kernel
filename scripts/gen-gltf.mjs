import { mkdirSync, writeFileSync } from "node:fs";

const SIZE = 1;
const HALF = SIZE / 2;

const faces = [
  { normal: [1, 0, 0], corners: [[HALF, -HALF, -HALF], [HALF, HALF, -HALF], [HALF, HALF, HALF], [HALF, -HALF, HALF]] },
  { normal: [-1, 0, 0], corners: [[-HALF, -HALF, HALF], [-HALF, HALF, HALF], [-HALF, HALF, -HALF], [-HALF, -HALF, -HALF]] },
  { normal: [0, 1, 0], corners: [[-HALF, HALF, -HALF], [-HALF, HALF, HALF], [HALF, HALF, HALF], [HALF, HALF, -HALF]] },
  { normal: [0, -1, 0], corners: [[-HALF, -HALF, HALF], [HALF, -HALF, HALF], [HALF, -HALF, -HALF], [-HALF, -HALF, -HALF]] },
  { normal: [0, 0, 1], corners: [[-HALF, -HALF, HALF], [HALF, -HALF, HALF], [HALF, HALF, HALF], [-HALF, HALF, HALF]] },
  { normal: [0, 0, -1], corners: [[HALF, -HALF, -HALF], [HALF, HALF, -HALF], [-HALF, HALF, -HALF], [-HALF, -HALF, -HALF]] },
];

const positions = [];
const normals = [];
const indices = [];
let base = 0;

for (const face of faces) {
  for (const corner of face.corners) {
    positions.push(...corner);
    normals.push(...face.normal);
  }
  indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  base += 4;
}

const positionsArray = new Float32Array(positions);
const normalsArray = new Float32Array(normals);
const indicesArray = new Uint16Array(indices);

const positionBytes = positionsArray.byteLength;
const normalBytes = normalsArray.byteLength;
const indexBytes = indicesArray.byteLength;

const buffer = Buffer.alloc(positionBytes + normalBytes + indexBytes);
Buffer.from(positionsArray.buffer, positionsArray.byteOffset, positionBytes).copy(buffer, 0);
Buffer.from(normalsArray.buffer, normalsArray.byteOffset, normalBytes).copy(buffer, positionBytes);
Buffer.from(indicesArray.buffer, indicesArray.byteOffset, indexBytes).copy(buffer, positionBytes + normalBytes);

const gltf = {
  asset: { version: "2.0", generator: "webgpu-render-kernel/gen-gltf" },
  buffers: [
    {
      uri: `data:application/octet-stream;base64,${buffer.toString("base64")}`,
      byteLength: buffer.byteLength,
    },
  ],
  bufferViews: [
    { buffer: 0, byteOffset: 0, byteLength: positionBytes },
    { buffer: 0, byteOffset: positionBytes, byteLength: normalBytes },
    { buffer: 0, byteOffset: positionBytes + normalBytes, byteLength: indexBytes },
  ],
  accessors: [
    { bufferView: 0, componentType: 5126, count: 24, type: "VEC3" },
    { bufferView: 1, componentType: 5126, count: 24, type: "VEC3" },
    { bufferView: 2, componentType: 5123, count: 36, type: "SCALAR" },
  ],
  meshes: [
    {
      primitives: [
        {
          attributes: { POSITION: 0, NORMAL: 1 },
          indices: 2,
          mode: 4,
        },
      ],
    },
  ],
  nodes: [{ mesh: 0 }],
  scenes: [{ nodes: [0] }],
  scene: 0,
};

mkdirSync("assets", { recursive: true });
writeFileSync("assets/cube.gltf", JSON.stringify(gltf, null, 2));
console.log(`assets/cube.gltf written, buffer ${buffer.byteLength} bytes`);