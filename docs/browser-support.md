# 浏览器支持

| 浏览器 | WebGPU | timestamp-query（GPU 计时） | 验证状态 |
|---|---|---|---|
| Chrome 113+ | 支持 | 需 `--enable-webgpu-developer-features` | 已实测（Chromium 同源） |
| Edge 113+ | 支持 | 需 `--enable-webgpu-developer-features` | 已实测 |
| Safari 26+ | 官方声明支持 | 可能不暴露 | **未实机验证**（本机 Windows） |
| Firefox | 默认未启用 | — | 未验证 |

说明：

- 未启用 `timestamp-query` 时，面板 `GPU` 显示 `n/a`，CPU / P95 / CULL 仍正常。
- Safari 26+（macOS 26 / iOS 26）为官方支持 WebGPU 的版本，但本机无 macOS/iOS，未做实机验证。
- 所有渲染路径只使用标准 WebGPU API，不依赖 Chrome 专有扩展；`WGSL` 未使用实验特性。