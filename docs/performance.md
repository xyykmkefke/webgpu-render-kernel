# P1 性能实测

> 记录粒子分档的实测帧时间，作为 M2 性能关的依据。数据来自内置浏览器（Chromium WebView，GPU 型号未识别），窗口尺寸即画布尺寸。

## 1. 粒子分档结果（剔除生效后）

| 档位 | 粒子总数 | 可见数（CULL） | 可见率 | FPS | CPU 帧时间 |
|---|---|---|---|---|---|
| 默认 | 12,000 | 4,462 | 37.2% | 132.2 | 7.57 ms |
| 中 | 100,000 | 35,873 | 35.9% | 129.1 | 7.75 ms |
| 高 | 500,000 | 179,153 | 35.8% | 101.2 | 9.88 ms |

复现地址：

- `/?particles=12000&spread=6`
- `/?particles=100000&spread=6`
- `/?particles=500000&spread=6`

## 2. 结论

1. **CPU 预算充足**：50 万粒子时 CPU 帧时间 9.88 ms，仍低于 60fps 的 16.6 ms 预算。
2. **剔除率约 64%**：三档可见率均为 36% 左右，并随相机缩放正常变化。
3. **GPU 时间未测**：内置浏览器不暴露 `timestamp-query`，GPU 行为空。
4. **分档可用**：`PARTICLE_SCALE` override constant 随档位缩小 billboard，50 万档未出现明显过曝。

## 3. 待补

- Chrome/Edge 下的 GPU 逐 Pass 耗时（GBuffer / Outline / Particles / Bloom / Tonemap）。
- 1080p 固定分辨率的稳定帧时间采样（当前为瞬时值）。

## 4. 视锥剔除实测

- **CPU 黄金标准**（`tests/frustum-coverage.test.ts`）：默认相机、FOV 45°、spread=6 下可见 27.9%。
- **GPU 实测**（CULL 面板）：默认相机可见约 36%，与 CPU 基准同量级（重生分布为均匀半径而非体积加权，略高）。
- **根因**：粒子 lifespan 1.5–4.5s，重生半径原先固定为 0.4–1.2，运行几秒后全部收缩到视野内，剔除率恒为 0；改为重生半径随 `spread` 缩放后剔除生效。
- **链路**：`counter → visibleList → finalize → drawIndirect` 全部正常。