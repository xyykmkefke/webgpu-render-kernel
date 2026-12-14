# P1 API 参考

> 面向 P3 接入的公共 API（`src/index.ts` 导出）。完整示例见 `docs/library-usage.md`。

## 初始化

### `initWebGPU(canvas)`

请求 adapter/device，配置 canvas 上下文，返回 `WebGPUContext`。失败时抛错。

```ts
const gpu = await initWebGPU(canvas);
// gpu: { device, gpuContext, format, canvas }
```

## 场景

### `Scene`

```ts
const scene = new Scene();
scene.add(mesh, modelMatrix?); // model 为列主序 mat4，默认单位矩阵
scene.clear();
```

### `createBoxGeometry(size)` / `loadGltfMesh(device, url)`

```ts
const mesh = uploadGeometry(gpu.device, createBoxGeometry(1.0));
const gltfMesh = await loadGltfMesh(gpu.device, "assets/model.gltf");
```

`loadGltfMesh` 为最小子集：单 primitive、POSITION/NORMAL/indices、内嵌或外部 buffer。

## 相机

### `OrbitCamera`

```ts
const camera = new OrbitCamera({
  distance: 4,
  aspect: 16 / 9,
  fovYRadians: Math.PI / 4,
  near: 0.1,
  far: 100,
});
camera.orbit(dTheta, dPhi);
camera.zoom(delta);
camera.update(); // 每帧调用
```

## 渲染器

### `new FrameRenderer(gpu, camera, scene, profiler?, shaderSources?, particleCount?, particleSpread?)`

| 参数 | 默认 | 说明 |
|---|---|---|
| `profiler` | `null` | 传入后启用面板与逐 Pass 计时 |
| `shaderSources` | `defaultShaderSources` | 可替换 WGSL 源（热重载） |
| `particleCount` | `12000` | 粒子总数 |
| `particleSpread` | `2.2` | 粒子分布半径 |

```ts
renderer.render();  // 每帧调用
renderer.destroy(); // 释放 GPU 资源
```

自适应降档：每 60 帧检查平均帧时间，>20ms 降 15%，<14ms 升 5%。

## 性能

### `Profiler`

```ts
const profiler = new Profiler(gpu.device);
profiler.beginPass(encoder, name);
profiler.endPass(encoder, name);
profiler.finish(encoder);
profiler.setParticleCounts(visible, total);
profiler.tick(now);
profiler.destroy();
```

面板显示：FPS、CPU、P95、MAX、GPU（需 timestamp-query）、CULL、逐 Pass 明细。

## 资源

### `TransientTexturePool`

```ts
const pool = new TransientTexturePool(gpu.device);
const texture = pool.acquire({ width, height, format, usage });
pool.release(texture);
pool.endFrame(); // 返回泄漏数
pool.destroyAll();
```

### `UniformRingAllocator` / `UniformRingBuffer`

256 字节对齐的环形分配，`UniformRingBuffer` 额外持有真实 GPUBuffer 并负责 `writeBuffer`。

## 调试参数

| 参数 | 说明 |
|---|---|
| `?particles=100000` | 粒子数 |
| `?spread=6` | 粒子分布半径 |
| `?resolution=1920x1080` | 固定分辨率并保持 16:9 |
| `?gltf=<url>` | 加载 glTF 替换默认立方体场景 |