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
  createBoxGeometry,
  uploadGeometry,
  Profiler,
} from "webgpu-render-kernel";

const canvas = document.querySelector<HTMLCanvasElement>("#app")!;
const gpu = await initWebGPU(canvas);

const camera = new OrbitCamera({ distance: 4, aspect: canvas.width / canvas.height });
const mesh = uploadGeometry(gpu.device, createBoxGeometry(1.4));
const profiler = new Profiler(gpu.device);
const renderer = new FrameRenderer(gpu, camera, mesh, profiler);

function frame(): void {
  camera.update();
  renderer.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
```

## 可调项

- `FrameRenderer` 构造参数：`profiler`、`shaderSources`、`particleCount`、`particleSpread`。
- 粒子数：`resolveParticleCount(search)`、`resolveParticleSpread(search)`。
- 资源：`TransientTexturePool`、`UniformRingAllocator` / `UniformRingBuffer`。
- 渲染图：`RenderGraph`、`RenderPassNode`。

## 注意

- 仅支持 WebGPU 浏览器（Chrome / Edge 113+）。
- `initWebGPU` 失败时会抛错，调用方需自行展示降级提示。