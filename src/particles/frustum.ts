const PLANE_COUNT = 6;
export const FRUSTUM_FLOATS = PLANE_COUNT * 4;

/**
 * 从 viewProjection 提取 6 个视锥平面（Gribb-Hartmann）。
 * 矩阵为列主序：元素 m[col * 4 + row]。
 * 输出平面已归一化，约定「平面内」为 dot(plane.xyz, p) + plane.w >= 0。
 */
export function extractFrustumPlanes(
  viewProjection: Float32Array,
  out: Float32Array,
): void {
  if (out.length < FRUSTUM_FLOATS) {
    throw new Error("out 长度不足 24");
  }

  const row = (r: number, c: number): number => viewProjection[c * 4 + r];

  const planes: Array<readonly [number, number, number, number]> = [
    [
      row(3, 0) + row(0, 0),
      row(3, 1) + row(0, 1),
      row(3, 2) + row(0, 2),
      row(3, 3) + row(0, 3),
    ],
    [
      row(3, 0) - row(0, 0),
      row(3, 1) - row(0, 1),
      row(3, 2) - row(0, 2),
      row(3, 3) - row(0, 3),
    ],
    [
      row(3, 0) + row(1, 0),
      row(3, 1) + row(1, 1),
      row(3, 2) + row(1, 2),
      row(3, 3) + row(1, 3),
    ],
    [
      row(3, 0) - row(1, 0),
      row(3, 1) - row(1, 1),
      row(3, 2) - row(1, 2),
      row(3, 3) - row(1, 3),
    ],
    [
      row(3, 0) + row(2, 0),
      row(3, 1) + row(2, 1),
      row(3, 2) + row(2, 2),
      row(3, 3) + row(2, 3),
    ],
    [
      row(3, 0) - row(2, 0),
      row(3, 1) - row(2, 1),
      row(3, 2) - row(2, 2),
      row(3, 3) - row(2, 3),
    ],
  ];

  for (let index = 0; index < PLANE_COUNT; index += 1) {
    const [a, b, c, d] = planes[index];
    const length = Math.hypot(a, b, c) || 1;
    out[index * 4] = a / length;
    out[index * 4 + 1] = b / length;
    out[index * 4 + 2] = c / length;
    out[index * 4 + 3] = d / length;
  }
}