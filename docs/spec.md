# P1 技术规格 · WebGPU 现代渲染微内核

## 1. 技术栈与参考基座
- **核心**：TypeScript + 原生 WebGPU API（可选 `software-mansion/TypeGPU` 做类型安全资源/WGSL）+ `wgpu-matrix` + Vite
- **参考思路**：`gkjohnson/three-gpu-pathtracer`（Compute 管线组织）、`ericflo/webgpu-virtual-mesh`（GPU 剔除思路）、`isaac-mason/gpucat`（极简节点渲染器）

## 2. 核心模块与技术难点
### 模块 1：声明式 Render Graph 与零 GC 资源池
- 痛点：原生 WebGPU 样板代码繁琐；每帧动态创建 `BindGroup` / 临时纹理易触发 GC 卡顿。
- 方案：轻量 Render Graph 依据 Pass 读写声明做**依赖拓扑排序**并**推导资源生命周期**（WebGPU 不暴露显式屏障，故不承诺「自动资源屏障」）；内置 `TransientTexture` 与 `Uniform/Storage Buffer` 环形缓冲池，实现稳态渲染零每帧内存分配。
- 约束：显式 `BindGroupLayout` / `PipelineLayout`，禁用 `layout: 'auto'`；`@group` 按更新频率分层（帧 / pass / draw）。

### 模块 2：Compute Shader 驱动管线
- 百万级动态粒子：Workgroup 共享内存实现 Curl Noise 流场与音频频谱响应粒子（可无缝对接 P3 舞台特效）。
- GPU Driven 视锥剔除：计算着色器内完成包围盒相交测试，写入 `IndirectDraw` 缓冲，降低 DrawCall 提交开销。

### 模块 3：多 Pass 风格化后处理链与实时 Profiling
- 链路：G-Buffer（Albedo / Normal / Depth）→ 屏幕空间描边（法线+深度 Sobel）→ 双 Kawase Bloom → ACES / AgX 色调映射。
- 集成 WebGPU `Timestamp Query` 实时显示每 Pass GPU 耗时（ms），支持 Vite 下 WGSL 热重载（HMR）。

## 3. 里程碑（6 周）
- **M1（1–2 周）**：WebGPU 设备初始化、轨道相机、**最小 glTF 子集**（position / normal / uv + baseColor，或程序化几何先行）、深度测试、Render Graph 资源骨架。
- **M2（3–4 周）**：百万级 GPU 粒子 + 视锥剔除；G-Buffer 离屏渲染、描边、Bloom 后处理链。
- **M3（5–6 周）**：GPU Profiling 面板 + WGSL 热重载调试器；抽离场景描述 API，封装为独立 npm 本地包供 P3 调用。

## 4. 验收标准（按设备分档）

| 档位 | 分辨率 | 三角面 | GPU 粒子 | 目标帧率 | 后处理 |
|---|---|---|---|---|---|
| 入门独显 / 高性能核显 | 1920×1080 | 10 万+ | 50 万 | 稳定 60fps | 完整 |
| 普通核显 | 1920×1080 | 10 万+ | 10–20 万 | 稳定 60fps | 完整（可降采样） |
| 低端核显 | 1280×720 | 5 万+ | 5 万 | ≥45fps | Bloom + 描边 |

- 帧率必须由 `Timestamp Query` 实测，禁止用静态标签冒充。
- 修改 WGSL 后 **1 秒内**无刷新热重载（以 HMR 时间戳实测）。

## 5. 工程约束（详见 `docs/reference/reference-analysis.md`）
1. 显式 BindGroupLayout / PipelineLayout，禁用 `layout: 'auto'`。
2. 所有 indirect 参数合并进单个 GPUBuffer。
3. 静态绘制用 RenderBundle 复用；动态内容靠更新 buffer。
4. 单 command encoder 覆盖 compute + render，一次 submit。
5. 每帧零 `createBuffer` / `createTexture` / `new Float32Array`（资源池 + scratch 复用）。

## 6. 关键参考链接
- toji.dev WebGPU Best Practices（BindGroup 复用 / 动态着色器）
- WebGPU Fundamentals（WGSL 底层）
- isaac-mason/gpucat、vercel-labs/nextjs-nights-shader、neurabytelabs/lithosphere
- software-mansion/TypeGPU、Orillusion、Three.js vs Babylon.js vs PlayCanvas 2026 对比

> 完整链接见根目录 `interest_projects_handbook.md` 第一章。
## 7. 实现状态与已落地差异（v0.1.0）

**已实现**：Render Graph 依赖拓扑排序 + 环检测、瞬态纹理池、Uniform 环形缓冲、Compute 粒子（sim/cull/finalize）、GPU 视锥剔除 + indirect 合并、G-Buffer(Albedo / Normal+Depth) → 法线描边 → 双 Kawase Bloom → ACES 色调映射、Timestamp Query 逐 Pass 计时、WGSL HMR、glTF 最小子集（position / normal / indices，支持 uint16 / uint32）、npm 包封装。

**与上文愿景的差异（当前为简化实现）**：粒子流场为 `sin` 近似而非 Curl Noise；描边为纯法线 8 邻域差而非「法线+深度 Sobel」；色调映射仅 ACES（未接 AgX）；未使用 RenderBundle（静态绘制仍走普通 draw）；默认/高档粒子为 1.2 万 / 50 万（非「百万级」默认）；未做 GPU 端包围盒层级剔除（仅视锥）。

**已知限制**：无 device lost 自动恢复；纹理池无上限淘汰；compute 三连当前手写录制、未纳入 RenderGraph 声明（依赖顺序靠代码约定）。