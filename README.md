# P1 · WebGPU 现代渲染微内核

## 定位
放弃通用引擎路线，聚焦现代 GPU 管线，做「代码干净、零冗余、专注 Compute Shader + 风格化后处理」的 WebGPU 图形学微内核，同时封装为 P3 的底层特效插件。

## 归属边界
- **负责**：Render Graph 与零 GC 资源池、Compute 粒子 / 视锥剔除、多 Pass 后处理链、GPU Profiling、WGSL 热重载、可复用 npm 包封装。
- **不负责**：完整编辑器、资产管线、物理 / 动画系统等通用引擎功能——一律不做。
- **下游**：被 **P3** 依赖（Bloom / 描边 / 粒子）。

## 目录
| 路径 | 用途 |
|---|---|
| `docs/spec.md` | 完整技术规格、模块难点、里程碑、验收标准、参考基座 |
| `src/` | 源码（后续 TS + WebGPU 工程） |
| `assets/` | 测试用 glTF 模型 / 环境贴图等 |

技术细节见 [`docs/spec.md`](docs/spec.md)。