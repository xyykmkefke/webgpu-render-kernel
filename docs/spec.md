# P1 技术规格 · WebGPU 现代渲染微内核

## 1. 技术栈与参考基座
- **核心**：TypeScript + 原生 WebGPU API（可选 `software-mansion/TypeGPU` 做类型安全资源/WGSL）+ `wgpu-matrix` + Vite
- **参考思路**：`gkjohnson/three-gpu-pathtracer`（Compute 管线组织）、`ericflo/webgpu-virtual-mesh`（GPU 剔除思路）、`isaac-mason/gpucat`（极简节点渲染器）

## 2. 核心模块与技术难点
### 模块 1：声明式 Render Graph 与零 GC 资源池
- 痛点：原生 WebGPU 样板代码繁琐；每帧动态创建 `BindGroup` / 临时纹理易触发 GC 卡顿。
- 方案：轻量 Render Graph 自动解析 Pass 读写依赖与资源屏障；内置 `TransientTexture` 与 `Uniform/Storage Buffer` 环形缓冲池，实现稳态渲染零每帧内存分配。

### 模块 2：Compute Shader 驱动管线
- 百万级动态粒子：Workgroup 共享内存实现 Curl Noise 流场与音频频谱响应粒子（可无缝对接 P3 舞台特效）。
- GPU Driven 视锥剔除：计算着色器内完成包围盒相交测试，写入 `IndirectDraw` 缓冲，降低 DrawCall 提交开销。

### 模块 3：多 Pass 风格化后处理链与实时 Profiling
- 链路：G-Buffer（Albedo / Normal / Depth）→ 屏幕空间描边（法线+深度 Sobel）→ 双 Kawase Bloom → ACES / AgX 色调映射。
- 集成 WebGPU `Timestamp Query` 实时显示每 Pass GPU 耗时（ms），支持 Vite 下 WGSL 热重载（HMR）。

## 3. 里程碑（6 周）
- **M1（1–2 周）**：WebGPU 设备初始化、轨道相机、glTF 网格/材质解析、深度测试、Render Graph 资源骨架。
- **M2（3–4 周）**：百万级 GPU 粒子 + 视锥剔除；G-Buffer 离屏渲染、描边、Bloom 后处理链。
- **M3（5–6 周）**：GPU Profiling 面板 + WGSL 热重载调试器；抽离场景描述 API，封装为独立 npm 本地包供 P3 调用。

## 4. 验收标准
Chrome / Edge / Safari 26+ 中，渲染 **10 万+ 三角面 + 50 万级 GPU 粒子 + 完整多 Pass 后处理** 稳定 **60fps**；修改 WGSL 后 **1 秒内**无刷新热重载。

## 5. 关键参考链接
- toji.dev WebGPU Best Practices（BindGroup 复用 / 动态着色器）
- WebGPU Fundamentals（WGSL 底层）
- isaac-mason/gpucat、vercel-labs/nextjs-nights-shader、neurabytelabs/lithosphere
- software-mansion/TypeGPU、Orillusion、Three.js vs Babylon.js vs PlayCanvas 2026 对比

> 完整链接见根目录 `interest_projects_handbook.md` 第一章。