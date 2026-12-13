# P1 参考 · 竞品评估与工程避坑

> 来源：工作区 `_local/interest_projects_handbook.md` 第一章「项目 1」，按项目切分。本仓库内独立维护；完整三项目版见工作区 `_local/`（仅本地、不入库）。

## 一、项目 1：WebGPU 现代渲染微内核与风格化实验场

### 1. 项目定位与目标
面对 Three.js、Babylon.js 与 Orillusion 对通用 Web3D 生态的绝对主导，本项目放弃"大而全引擎"路线，聚焦现代 GPU 渲染管线（WGSL 着色器、Compute Shader 并行计算与风格化后处理），打磨一个**高帧率、零冗余分配、代码干净**的图形学微内核，并可直接封装为项目 3 的底层特效插件。

### 2. 技术栈与核心模块
- **核心技术栈**：TypeScript + 原生 WebGPU API（或 `software-mansion/TypeGPU`）+ WGSL + `wgpu-matrix` + Vite
- **模块 1：声明式 Render Graph 与零 GC 资源池**
  - 自动解析 Pass 读写依赖与资源屏障；维护 `TransientTexture` 与 `Uniform/Storage Buffer` 环形缓冲池，避免每帧动态创建 `BindGroup` 引起的 GC 卡顿。
- **模块 2：Compute Shader 驱动管线**
  - 基于 Workgroup 共享内存实现百万级 Curl Noise / 音频响应粒子模拟；实现 GPU Driven 视锥剔除并写入 `IndirectDraw` 缓冲。
- **模块 3：多 Pass 风格化后处理链与 Profiling**
  - 串联 G-Buffer（Albedo / Normal / Depth）→ 屏幕空间轮廓描边（法线/深度 Sobel 边缘检测）→ 双 Kawase Bloom 辉光 → ACES / AgX 色调映射。
  - 集成 WebGPU `Timestamp Query` 实时统计各 Pass 耗时（ms），支持 Vite 下的 WGSL 热重载。

### 3. 里程碑与验收标准（6 周）
- **M1（第 1–2 周）**：跑通 WebGPU 初始化、相机控制、glTF 解析、深度测试与 Render Graph 资源池。
- **M2（第 3–4 周）**：接入 Compute Shader 粒子/剔除管线与 G-Buffer、描边、Bloom 多 Pass 后处理。
- **M3（第 5–6 周）**：完成 GPU Profiling 面板与 WGSL 热重载，封装为本地 npm 包供项目 3 调用。
- **验收标准**：普通核显/入门独显浏览器中，渲染 **10 万+ 三角面 + 50 万级 GPU 粒子 + 多 Pass 后处理**稳定 **60fps**，修改 WGSL 后 1 秒内热重载。

### 4. 精选参考资料库
- **规范与最佳实践**：[toji.dev WebGPU Best Practices](https://toji.dev/webgpu-best-practices/dynamic-shader-construction.html)（Chrome WebGPU 规范编辑亲撰，专讲 BindGroup 复用与动态着色器构建）；[WebGPU Fundamentals](https://webgpufundamentals.org/webgpu/lessons/ja/webgpu-wgsl-function-reference.html)（从零学 WGSL 与底层原理）。
- **轻量架构与 TSL 标杆**：[isaac-mason/gpucat](https://github.com/isaac-mason/gpucat)（极简 TS WebGPU 节点渲染器，支持 Compute 与 Indirect Draw）；[vercel-labs/nextjs-nights-shader](https://github.com/vercel-labs/nextjs-nights-shader)（TSL 实现 14.6 万星体、流体速度场、Bloom 与 Bayer 抖动）；[neurabytelabs/lithosphere](https://github.com/neurabytelabs/lithosphere)（Three.js r182 TSL 参数面板与音频响应实验场）。
- **引擎与 Compute 参考**：[software-mansion/TypeGPU](https://github.com/software-mansion/TypeGPU)（配套实战：[Depth-aware light injection in TypeGPU](https://playknot.co.jp/column/article/n5d1be1b7755f/)）；[gkjohnson/three-gpu-pathtracer](https://github.com/gkjohnson/three-gpu-pathtracer)；[Orillusion](https://www.orillusion.com/en/)；[Three.js vs Babylon.js vs PlayCanvas 2026 对比](https://www.utsubo.com/ja/blog/threejs-vs-babylonjs-vs-playcanvas-comparison)；[WebGPU Samples 性能调优](https://blog.csdn.net/gitblog_00175/article/details/158277766)。