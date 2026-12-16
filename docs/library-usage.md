# npm 包使用说明

## 安装（本地）

在 P3 前端工程中：

```bash
npm install ../webgpu-render-kernel
```

或在 `package.json` 中：

```json
{
  "dependencies": {
    "webgpu-render-kernel": "file:../webgpu-render-kernel"
  }
}
```

## 构建

```bash
npm run build:lib
```

输出 `dist-lib/`：

- `webgpu-render-kernel.js`（ESM）
- `index.d.ts` 及模块声明

## 最小示例

```ts
import {
  initWebGPU,
  FrameRenderer,
  OrbitCamera,
  Scene,
  createBoxGeometry,
  uploadGeometry,
  Profiler,
} from "webgpu-render-kernel";

async function main(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>("#app");
  if (!canvas) {
    throw new Error("未找到 #app canvas");
  }

  const gpu = await initWebGPU(canvas);
  const camera = new OrbitCamera({
    distance: 4,
    aspect: Math.max(1, canvas.clientWidth) / Math.max(1, canvas.clientHeight),
  });
  const mesh = uploadGeometry(gpu.device, createBoxGeometry(1.4));
  const scene = new Scene().add(mesh);
  const profiler = new Profiler(gpu.device);
  const renderer = new FrameRenderer(gpu, camera, scene, profiler);

  const frame = (now: number): void => {
    camera.update();
    renderer.render();
    profiler.tick(now);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

void main();
```

> **不要使用顶层 `await`**：Vite 默认构建 target 不支持 Top-level await，会报
> `Top-level await is not available in the configured target environment`。
> 用 `async main()` 包裹，或在 `vite.config.ts` 设 `build.target: "es2022"`。

## 可调项

- `FrameRenderer` 构造参数：`profiler`、`shaderSources`、`particleCount`、`particleSpread`。
- 粒子数：`resolveParticleCount(search)`、`resolveParticleSpread(search)`。
- 资源：`TransientTexturePool`、`UniformRingAllocator` / `UniformRingBuffer`。
- 渲染图：`RenderGraph`、`RenderPassNode`。

## 可运行示例

`examples/consumer/` 是真实消费工程：

```bash
cd examples/consumer
npm install
npm run build
npm run dev
```

它通过 `"webgpu-render-kernel": "file:../.."` 引用本包，渲染与主 Demo 一致。

## 注意

- 仅支持 WebGPU 浏览器（Chrome / Edge 113+）。
- `initWebGPU` 失败时会抛错，调用方需自行展示降级提示。
- GPU 逐 Pass 计时需要浏览器启用 `timestamp-query`（Edge/Chrome 开发者 flag）。