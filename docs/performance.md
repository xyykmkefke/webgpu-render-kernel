# P1 性能实测

> 记录粒子分档的实测帧时间，作为 M2 性能关的依据。数据来自内置浏览器（Chromium WebView，GPU 型号未识别），窗口尺寸即画布尺寸。

## 1. 粒子分档结果

| 档位 | 粒子总数 | 可见数（CULL） | FPS | CPU 帧时间 |
|---|---|---|---|---|
| 默认 | 12,000 | 12,000 | 165.0 | 6.06 ms |
| 中 | 100,000 | 98,880 | 135.0 | 7.41 ms |
| 高 | 500,000 | 500,000 | 90.2 | 11.08 ms |

复现地址：

- `/?particles=12000`
- `/?particles=100000`
- `/?particles=500000`

## 2. 结论

1. **CPU 预算充足**：50 万粒子时 CPU 帧时间 11.08 ms，仍低于 60fps 的 16.6 ms 预算。
2. **GPU 时间未测**：内置浏览器不暴露 `timestamp-query`，GPU 行为空；需 Chrome/Edge 实测逐 Pass 耗时。
3. **剔除收益未充分体现**：粒子分布在半径 2.2 球内，相机距离 4、FOV 45° 时几乎全部落在视锥内，10 万档仅剔除 1.1%，50 万档为 0%。要验证剔除收益需扩大粒子分布或拉近相机。
4. **分档可用**：`PARTICLE_SCALE` override constant 让高档位 billboard 自动缩小，50 万档未出现明显过曝。

## 3. 待补

- Chrome/Edge 下的 GPU 逐 Pass 耗时（GBuffer / Outline / Particles / Bloom / Tonemap）。
- 更大粒子分布下的剔除率（目标 >30%）。
- 1080p 固定分辨率的稳定帧时间采样（当前记录为瞬时值）。
## 4. 视锥剔除实测

- **CPU 黄金标准**（`tests/frustum-coverage.test.ts`）：默认相机、FOV 45°、spread=6 下可见 27.9%。
- **GPU 实测**（CULL 面板）：修复后默认相机可见约 28%，与 CPU 基准一致，并随缩放正常变化。
- **根因**：粒子 lifespan 1.5–4.5s，重生半径原先固定为 0.4–1.2，运行几秒后全部收缩到视野内，剔除率恒为 0；改为重生半径随 `spread` 缩放后，粒子恢复到球内分布，剔除生效。
- **链路**：`counter → visibleList → finalize → drawIndirect` 全部正常。