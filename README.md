# P1 · WebGPU 现代渲染微内核

> **已封存（2026-12-18）**：本仓库不再维护、不接受功能改动；内容保留供查阅与复用。封存原因与复用提示见 [STATUS.md](STATUS.md)；解封须先在工作区 TODO.md 封存登记表登记原因。

## 定位
放弃通用引擎路线，聚焦现代 GPU 管线，做「代码干净、零冗余、专注 Compute Shader + 风格化后处理」的 WebGPU 图形学微内核，同时封装为 P3 的底层特效插件。

## 归属边界
- **负责**：Render Graph 与零 GC 资源池、Compute 粒子 / 视锥剔除、多 Pass 后处理链、GPU Profiling、WGSL 热重载、可复用 npm 包封装。
- **不负责**：完整编辑器、资产管线、物理 / 动画系统等通用引擎功能——一律不做。
- **下游**：被 **P3** 依赖（Bloom / 描边 / 粒子）。

## 当前状态（里程碑进展）

| 里程碑 | 内容 | 状态 |
|---|---|---|
| M1 | 设备初始化 / 轨道相机 / 程序化网格 / 深度测试 / Render Graph 资源骨架 | ✅ |
| M2 | GPU 粒子（Compute 流场）/ 实例级视锥剔除 / G-Buffer / 描边 / Bloom | ✅ |
| M3 | 逐 Pass GPU 计时 / WGSL 模块级热重载 / npm 包封装 | ✅ |

调试参数（URL query）：

| 参数 | 说明 |
|---|---|
| `?particles=100000` | 粒子数（默认 12000，上限 50 万） |
| `?spread=6` | 粒子分布半径（默认 2.2） |
| `?resolution=1920x1080` | 固定渲染分辨率并保持 16:9 等比显示 |
| `?gltf=<url>` | 加载 glTF 模型替换默认立方体场景（内置素材 `assets/cube.gltf`） |
| `?panel=1` | 右下角显示参数面板 |

实测数据见 [`docs/performance.md`](docs/performance.md)。

## 技术栈
- Vite 5 + TypeScript 5 + 原生 WebGPU（WGSL）
- 依赖：`wgpu-matrix`；测试框架：`vitest`
- 包管理：npm

## 前置要求
- 支持 WebGPU 的较新版本浏览器（Chrome / Edge 等）
- Node.js 18+

## 快速开始
```bash
npm install
npm run dev
```
打开终端输出的本地地址，即可看到程序化立方体 + GPU 粒子 + 描边 / Bloom / Tonemap 后处理链，左上角为实时性能面板（FPS / CPU / GPU / CULL），支持拖拽旋转与滚轮缩放。

## 脚本说明
| 脚本 | 说明 |
|---|---|
| `npm run dev` | 启动 Vite 开发服务器 |
| `npm run build` | 类型检查并构建生产产物到 `dist/` |
| `npm run build:lib` | 构建 npm 库产物到 `dist-lib/`（ESM + d.ts） |
| `npm run preview` | 本地预览构建产物 |
| `npm run typecheck` | 仅执行 TypeScript 类型检查 |
| `npm test` | 运行 Vitest 单元测试 |

## 作为 npm 包使用（M3 交付）
P3 通过本地依赖引用本内核：

```json
{
  "dependencies": {
    "webgpu-render-kernel": "file:../webgpu-render-kernel"
  }
}
```

完整 API、安装与示例见 [`docs/library-usage.md`](docs/library-usage.md)。

## 目录结构
```text
.
├── index.html
├── src/
│   ├── main.ts          # 演示入口：相机 / 交互 / 帧循环
│   ├── index.ts         # npm 包公共 API
│   ├── core/            # WebGPU device / queue 初始化
│   ├── graph/           # RenderGraph：Pass 依赖拓扑排序
│   ├── resource/        # 瞬态纹理池 / Uniform 环形缓冲
│   ├── geometry/        # 程序化几何 / glTF 加载
│   ├── scene/           # 轨道相机
│   ├── renderer/        # 帧编排 / 网格上传
│   ├── passes/          # G-Buffer / 描边 / Bloom / Tonemap / 粒子
│   ├── particles/       # 粒子数据 / 视锥平面
│   ├── profiler/        # GPU 计时 / CPU 帧统计 / 调试面板
│   └── shaders/         # WGSL（含模块级热重载）
├── tests/               # Vitest 单元测试（不依赖真实 WebGPU）
├── docs/
│   ├── spec.md              # 完整技术规格
│   ├── performance.md       # 性能实测数据
│   ├── development-flow.md  # 开发流程（六关 + 终审）
│   ├── library-usage.md     # npm 包使用说明
│   ├── api.md               # 公共 API 参考
│   ├── browser-support.md   # 浏览器支持与验证状态
│   └── reference/           # 参考分析与取舍
├── assets/              # 内置 glTF 素材（cube.gltf）
├── scripts/             # glTF 生成 / bundle 体积 / lib 冒烟
├── package.json
├── tsconfig.json
├── vite.config.ts
└── vite.lib.config.ts   # npm 库构建配置
```

## 许可
本项目基于 [MIT License](LICENSE) 发布。Copyright (c) 2026 xyykmkefke。

技术细节见 [`docs/spec.md`](docs/spec.md)。