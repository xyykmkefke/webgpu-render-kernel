import type { GpuMesh } from "../renderer/mesh";

export interface SceneInstance {
  mesh: GpuMesh;
  /** 世界变换（列主序 mat4）。 */
  model: Float32Array<ArrayBuffer>;
}

export function identityMat4(): Float32Array<ArrayBuffer> {
  const matrix = new Float32Array(16);
  matrix[0] = 1;
  matrix[5] = 1;
  matrix[10] = 1;
  matrix[15] = 1;
  return matrix;
}

/**
 * 场景描述：持有若干网格实例及其世界变换。
 * GBufferPass 会为每个实例创建 model uniform 绑定。
 */
export class Scene {
  readonly instances: SceneInstance[] = [];

  add(mesh: GpuMesh, model?: Float32Array<ArrayBuffer>): this {
    this.instances.push({ mesh, model: model ?? identityMat4() });
    return this;
  }

  clear(): void {
    this.instances.length = 0;
  }
}