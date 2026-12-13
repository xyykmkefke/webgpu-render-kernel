# P1 参考分析 · 微内核架构取舍

> **一句话**：P1 不是通用引擎，而是「用 Render Graph 组织 Compute Shader + 多 Pass 全屏后处理」的 GPU 管线内核，最终以 npm 包向 P3 输出 Bloom / 描边 / 粒子能力。不做编辑器、资产管线、物理与动画系统。
>
> **结论**：参考价值最高的是 **toji.dev WebGPU Best Practices**（工程铁律）与 **gpucat**（架构骨架）；TypeGPU 是可选的另一条路线；nights-shader / lithosphere 是效果与参数参考，其中 lithosphere 同时是**反面工程案例**；virtual-mesh 只借 compute 剔除思路。

## 1. 参考筛选总表

| 参考 | 性质 | 可直接借鉴 | 对 P1 的落点 | 取舍 |
|---|---|---|---|---|
| toji.dev · Bind Groups | 规范级最佳实践 | 显式 layout、按更新频率拆 group、跨 pipeline 复用 layout | 模块 1 资源池与 BindGroup 缓存 | **强采纳** |
| toji.dev · Dynamic Shader | 规范级最佳实践 | 模板字符串构造 WGSL、override constants、tagged template 预处理 | 模块 3 WGSL 热重载 | **强采纳** |
| toji.dev · Indirect Draws | 性能实证 | 所有 indirect args 合并进单个 GPUBuffer（3ms→10μs） | 模块 2 GPU 剔除 | **强采纳** |
| toji.dev · Render Bundles | 性能实证 | 静态命令编码一次复用；命令静态、资源可动态 | M1 场景绘制 / 后处理链 | **强采纳** |
| isaac-mason/gpucat | 极简 TS 渲染器 | 目录分层、frame→pass→submit、draw bin、Uniform 分组、Inspector | 模块 1 与模块 3 的整体骨架 | **架构对标** |
| vercel-labs/nights-shader | TSL 实验场 | 146k 星点 billboard、半分辨率分离高斯 Bloom、ping-pong 流体 RT、Bayer 抖动 | 模块 2/3 效果与 RT 池需求 | 技法参考 |
| neurabytelabs/lithosphere | TSL 实验场 | 参数面板、presets、JSON/TSL 导出 | 模块 3 调试面板形态 | 反面案例 |
| software-mansion/TypeGPU | TS 写 shader 工具链 | 类型安全 buffer、可粒度 eject、Kit 生态 | 后期粒子/实例 schema | 可选，M1 不用 |
| gkjohnson/three-gpu-pathtracer | three.js 路径追踪 | 多 compute pass 编排、累积缓冲、denoise/upscale 顺序 | 后处理链的多 pass 串联 | 仅借编排 |
| ericflo/webgpu-virtual-mesh | micro-LOD 几何引擎 | 三角形级 compute compaction、ping-pong Hi-Z、SharedGpuPageArena | 模块 2 剔除升级方向 | 超范围，借思路 |
| Orillusion | 通用 Web3D 引擎 | — | — | **排除** |

## 2. 五条工程铁律（来自 toji，直接约束代码）

1. **禁用 `layout: 'auto'`**：显式 `GPUBindGroupLayout` + `GPUPipelineLayout`。auto 生成的 layout 只能被单个 pipeline 复用，会导致重复 `setBindGroup` 与不可预测的静态使用裁剪。
2. **BindGroup 按更新频率分层**：`@group(0)` 每帧（camera / screen）、`@group(1)` 每 pass（材质 / 后处理参数）、`@group(2)` 每 draw（model matrix）。低频在前。
3. **Indirect 参数合并**：所有 `drawIndirect` 参数写入**同一张**大 buffer。Chrome/D3D12 会为每张 indirect buffer 注入一次隐藏验证 dispatch，分散存放会吃掉 50% pass 时间。
4. **RenderBundle 编码一次复用**：bundle 不继承 pass 状态，必须自包含 pipeline/bindgroup/vertex；但绑定资源可逐帧更新。
5. **单 command encoder 覆盖 compute + render**：一次 `submit`，compute 写 buffer 与后续 draw 读 buffer 之间无 CPU 同步点。

## 3. 架构骨架（源码级对标 gpucat）

gpucat 的实际目录分层（`src/`）：

```text
camera/  controls/  core/  geometry/  inspector/  material/
math/    nodes/     objects/  renderer/  scene/  schema/  texture/  utils/
```

映射到 P1 的建议目录（**保持同等职责边界**）：

```text
src/
├── core/        # device / queue / limits / adapter 初始化
├── renderer/    # frame → pass → submit，command encoder 生命周期
├── graph/       # RenderGraph：pass 读写声明、拓扑排序、资源生命周期
├── resource/    # TransientTexture 池、Uniform Ring Buffer、BindGroup 缓存
├── scene/       # Scene / Object3D / Mesh / Geometry / Camera / Controls
├── material/    # Pipeline 描述、WGSL 模块管理、override constants
├── passes/      # gbuffer / outline / bloom / tonemap
├── compute/     # particles / frustum-cull / indirect 写入
├── profiler/    # Timestamp Query、draw call 统计
└── inspector/   # 开发期面板（按需动态加载，不进默认产物）
```

其余可复用原则：
- **帧模型**：引擎不持有 `requestAnimationFrame`，主循环归调用方。
- **绘制排序（bin）**：opaque 先、按 pipeline+material 分组、组内近→远；transparent 后、远→近；`renderOrder` 最高优先。
- **矩阵更新显式化**：`updateWorldMatrix()` / `updateViewMatrix()` / `updateProjectionMatrix()` 按需调用，不自动逐帧 tick。
- **Inspector**：GPU 耗时、draw call 数、内存、场景树、shader 源码面板。

## 4. 三模块落地建议

### 模块 1 · Render Graph + 零 GC 资源池
- **TransientTexture 池**：以 `(width, height, format, sampleCount)` 为键复用；帧内引用计数，帧末统一归还，不 `destroy`。nights-shader 的半分辨率 ping-pong 流体 RT 正是该池的典型消费者。
- **Uniform Ring Buffer**：frame / pass / draw 三级环形切片，写入连续区间。
- **预分配 scratch**：`Float32Array` 等临时数组常驻，禁止每帧 `new`。
- **BindGroup 槽位缓存**：layout 固定，换资源只换 buffer offset / texture view。
- **注意**：WebGPU 无显式 barrier，「自动解析依赖与屏障」应表述为「pass 读写依赖拓扑排序 + 资源生命周期推导」。

### 模块 2 · Compute Shader 驱动管线
- **粒子**：storage buffer ping-pong + workgroup 共享内存实现 Curl Noise；渲染用 camera-facing billboard quad（参考 nights-shader 的 146k 星点做法）。
- **视锥剔除**：compute 写「可见实例索引表」+ **单张** indirect args buffer；CPU 不读回。
- **升级方向**：virtual-mesh 证明可做**三角形级 compaction**（砍 75–83% 死三角形）+ **ping-pong Hi-Z 遮挡剔除**。P1 先做实例级，M2 末期再评估三角形级。
- **规模分档**：50 万粒子是独显目标；核显按 10–20 万分档，用 override constants 调节 workgroup 与容量。

### 模块 3 · 多 Pass 后处理 + Profiling
- **链路**：G-Buffer（Albedo / Normal / Depth）→ 深度+法线 Sobel 描边 → 双 Kawase 降/升采样 Bloom → ACES / AgX 色调映射。
- **Bloom 参数基线**（nights-shader 实测可用）：bright-pass → 半分辨率 separable 9-tap gaussian → additive composite，带边缘 fade。
- **全屏 pass 共享 layout**：一个全屏 vertex + 多个 fragment 变体共用同一 pipeline layout。
- **Timestamp Query**：每 pass 包裹 `timestampWrite`；被注入的 indirect 验证 dispatch **不计入** pass 时间。
- **WGSL 热重载**：`import src from './x.wgsl?raw'` + `import.meta.hot.accept` 重建 ShaderModule / Pipeline（目标 <1s）；质量档位用 `override` constants，避免重建 module。
- **调试面板**：按需 `import()`，参考 nights-shader 的 `?debug` + lil-gui，不进入默认 bundle。

## 5. 参考取舍备忘

- **Orillusion / Three.js / Babylon**：通用引擎路线，与「小而专」定位冲突，仅作能力对照。
- **three-gpu-pathtracer**：PBR 路径追踪不是 P1 目标，只借 compute pass 编排与「累积→去噪→上采样」顺序。
- **TypeGPU**：`npx typegpu@latest` 可生成 Vite 工程，Kit 已提供相机/光照/后处理/粒子；但这等于换一条技术路线，M1 坚持原生 WebGPU，后期若粒子 schema 复杂再评估。
- **nights-shader**：TSL 不采用，但星点 billboard、Bloom 参数、半分辨率 ping-pong、Bayer 抖动、按需 GUI 均可直接复用。
- **lithosphere**：**反面工程案例**——作者自述无测试、`tsc` 有 6 处错误、头部「60 FPS LOCKED」只是静态标签而非实测。P1 从第一天起就必须有 vitest + typecheck + 真实帧时间测量。
- **webgpu-virtual-mesh**：micro-LOD + HTTP Range 流式属资产管线，P1 不做；只借其 compute 剔除、compaction、shared pool 与 O(1) LRU 思路。

## 6. 与现有 spec 的差异（已在 `docs/spec.md` 修订）

1. 「自动解析资源屏障」→「依赖拓扑排序 + 资源生命周期推导」。
2. 验收标准「50 万粒子 + 60fps」→ 按设备/分辨率/粒子档位分档。
3. M1「glTF 网格/材质解析」→「最小 glTF 子集（position / normal / uv + baseColor），或程序化几何先行」。

## 7. 精选链接

- toji.dev WebGPU Best Practices: <https://toji.dev/webgpu-best-practices/>
- WebGPU Fundamentals: <https://webgpufundamentals.org/>
- isaac-mason/gpucat: <https://github.com/isaac-mason/gpucat>
- software-mansion/TypeGPU: <https://github.com/software-mansion/TypeGPU>
- gkjohnson/three-gpu-pathtracer: <https://github.com/gkjohnson/three-gpu-pathtracer>
- vercel-labs/nextjs-nights-shader: <https://github.com/vercel-labs/nextjs-nights-shader>
- neurabytelabs/lithosphere: <https://github.com/neurabytelabs/lithosphere>
- ericflo/webgpu-virtual-mesh: <https://github.com/ericflo/webgpu-virtual-mesh>