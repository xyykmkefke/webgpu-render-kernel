# P1 · WebGPU 现代渲染微内核

## 定位
放弃通用引擎路线，聚焦现代 GPU 管线，做「代码干净、零冗余、专注 Compute Shader + 风格化后处理」的 WebGPU 图形学微内核，同时封装为 P3 的底层特效插件。

## 归属边界
- **负责**：Render Graph 与零 GC 资源池、Compute 粒子 / 视锥剔除、多 Pass 后处理链、GPU Profiling、WGSL 热重载、可复用 npm 包封装。
- **不负责**：完整编辑器、资产管线、物理 / 动画系统等通用引擎功能——一律不做。
- **下游**：被 **P3** 依赖（Bloom / 描边 / 粒子）。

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
打开终端输出的本地地址，即可看到背景色随时间变化的清屏画面。

## 脚本说明
| 脚本 | 说明 |
|---|---|
| `npm run dev` | 启动 Vite 开发服务器 |
| `npm run build` | 类型检查并构建生产产物到 `dist/` |
| `npm run preview` | 本地预览构建产物 |
| `npm run typecheck` | 仅执行 TypeScript 类型检查 |
| `npm test` | 运行 Vitest 单元测试 |

## 目录结构
```text
.
├── index.html
├── src/
│   ├── main.ts          # 入口：初始化 WebGPU 并驱动渲染循环
│   └── core/
│       └── device.ts    # WebGPU adapter/device/context 初始化
├── tests/
│   └── smoke.test.ts    # Vitest 纯函数冒烟测试（不依赖真实 WebGPU）
├── docs/
│   └── spec.md          # 完整技术规格
├── assets/              # 测试用 glTF 模型 / 环境贴图等
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## 目录
| 路径 | 用途 |
|---|---|
| `docs/spec.md` | 完整技术规格、模块难点、里程碑、验收标准、参考基座 |
| `src/` | 源码（TS + WebGPU 工程） |
| `assets/` | 测试用 glTF 模型 / 环境贴图等 |

## 许可
本项目基于 [MIT License](LICENSE) 发布。Copyright (c) 2026 xyykmkefke。

技术细节见 [`docs/spec.md`](docs/spec.md)。