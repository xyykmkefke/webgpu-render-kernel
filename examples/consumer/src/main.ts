import {
  createBoxGeometry,
  FrameRenderer,
  initWebGPU,
  OrbitCamera,
  Profiler,
  uploadGeometry,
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
  const profiler = new Profiler(gpu.device);
  const renderer = new FrameRenderer(gpu, camera, mesh, profiler);

  const resize = (): void => {
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    camera.setAspect(width / height);
  };
  resize();
  window.addEventListener("resize", resize);

  const frame = (now: number): void => {
    camera.orbit(0.004, 0);
    camera.update();
    renderer.render();
    profiler.tick(now);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

void main();