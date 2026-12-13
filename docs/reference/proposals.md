# P1 参考 · 精修立项说明书

> 来源：工作区 `_local/refined_interest_project_proposals.md`「项目 1（升级版）」，按项目切分。本仓库内独立维护；完整版见工作区 `_local/`（仅本地、不入库）。

## 项目 1（升级版）：WebGPU 现代渲染微内核与风格化实验场

### 1. 项目定位与差异化策略
浏览器端 3D 生态已被 **Three.js**（r171 起原生内置零配置 `WebGPURenderer`）、**Babylon.js**（9.0 全量支持 WGSL）与 **Orillusion** 等成熟框架主导。若从零开发"通用型 Web3D 引擎"不仅工作量巨大，也毫无生态胜算。

**本项目核心定位**：不追求大而全的商业引擎功能，而是聚焦现代 GPU 管线，打造一个**"代码干净、零冗余封装、专注 Compute Shader 与风格化后处理"的 WebGPU 图形学微内核**——既能作为硬核图形学作品集展示，又可直接作为**项目 3（虚拟歌姬舞台）**的底层后处理与粒子特效插件。

### 2. 技术栈与参考基座
- **核心技术栈**：TypeScript + 原生 WebGPU API（可结合 `software-mansion/TypeGPU` 实现类型安全的 GPU 资源与 WGSL 着色器编写）+ `wgpu-matrix` + Vite
- **参考思路**：`gkjohnson/three-gpu-pathtracer`（Compute 管线组织）、`ericflo/webgpu-virtual-mesh`（GPU 剔除思路）

### 3. 核心模块与技术难点

#### 模块 1：声明式 Render Graph（渲染图）与零 GC 资源池
- **痛点**：原生 WebGPU 样板代码繁琐，每帧动态创建 `BindGroup` 或临时纹理极易引发 JS 垃圾回收（GC）卡顿。
- **方案**：实现轻量级 Render Graph，自动解析 Pass 之间的读写依赖与资源屏障；内置 `TransientTexture` 与 `Uniform/Storage Buffer` 环形缓冲池，实现稳态渲染零每帧内存分配。

#### 模块 2：Compute Shader 驱动的 GPU 管线
- **百万级动态粒子系统**：利用 Compute Shader 与 Workgroup 共享内存实现 Curl Noise 流场与音频频谱响应粒子（可与项目 3 舞台特效无缝对接）。
- **GPU Driven 视锥剔除（Frustum Culling）**：在计算着色器中完成包围盒相交测试，写入 `IndirectDraw` 缓冲，减少 CPU 到 GPU 的 DrawCall 提交开销。

#### 模块 3：多 Pass 风格化后处理链与实时 Profiling
- 串联 **G-Buffer 几何通道（Albedo / Normal / Depth）** → **屏幕空间轮廓描边（基于法线与深度差异的 Sobel 边缘检测）** → **双 Kawase 降采样 Bloom 辉光** → **ACES / AgX 色调映射**。
- 集成 WebGPU `Timestamp Query` 硬件计时器，在页面右上角实时显示每个 Pass 的 GPU 耗时（ms），并支持 Vite 环境下的 WGSL 着色器热重载（HMR）。

### 4. 分阶段里程碑（6 周路线）
- **M1（第 1–2 周 · 微内核与基础管线）**：跑通 WebGPU 设备初始化、轨道相机、glTF 网格/材质解析、深度测试与 Render Graph 资源管理骨架。
- **M2（第 3–4 周 · Compute 与多 Pass 后处理）**：接入百万级 GPU 粒子模拟与视锥剔除；打通 G-Buffer 离屏渲染、法线/深度描边与 Bloom 后处理链。
- **M3（第 5–6 周 · 工具化与插件封装）**：上线 GPU 耗时 Profiling 面板与 WGSL 热重载调试器；抽离干净的场景描述 API，封装为独立 npm 本地包供项目 3 调用。

### 5. 验收标准
在普通笔记本核显或入门独显浏览器（Chrome / Edge / Safari 26+）中，渲染 **10 万+ 三角面 + 50 万级 GPU 粒子 + 完整多 Pass 后处理** 稳定保持 **60fps**，且支持修改 WGSL 代码后 1 秒内无刷新热重载。