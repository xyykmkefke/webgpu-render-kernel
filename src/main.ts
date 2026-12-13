import { initWebGPU } from "./core/device";
import type { WebGPUContext } from "./core/device";
import { createBoxGeometry } from "./geometry/box";
import { Profiler } from "./profiler/profiler";
import { FrameRenderer } from "./renderer/frame-renderer";
import { uploadGeometry } from "./renderer/mesh";
import { OrbitCamera } from "./scene/orbit-camera";

function showFallback(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  const el = document.createElement("div");
  el.style.cssText =
    "position:fixed;inset:0;display:flex;align-items:center;justify-content:center;" +
    "font-family:system-ui,sans-serif;background:#111;color:#eee;text-align:center;padding:24px;line-height:1.6;";
  el.innerHTML =
    "<div><h2>无法启动 WebGPU</h2>" +
    `<p>${message}</p>` +
    "<p>请使用支持 WebGPU 的较新版本浏览器（如 Chrome / Edge）。</p></div>";
  document.body.appendChild(el);
}

function startRenderLoop(canvas: HTMLCanvasElement, gpu: WebGPUContext): void {
  const camera = new OrbitCamera({
    distance: 4,
    aspect: Math.max(1, canvas.clientWidth) / Math.max(1, canvas.clientHeight),
  });
  const geometry = createBoxGeometry(1.4);
  const mesh = uploadGeometry(gpu.device, geometry);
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

  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  canvas.addEventListener("pointerdown", (event: PointerEvent) => {
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener("pointermove", (event: PointerEvent) => {
    if (!dragging) {
      return;
    }
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    camera.orbit(dx * 0.006, dy * 0.006);
  });

  const endDrag = (event: PointerEvent): void => {
    dragging = false;
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  canvas.addEventListener(
    "wheel",
    (event: WheelEvent) => {
      event.preventDefault();
      camera.zoom(event.deltaY * 0.001);
    },
    { passive: false },
  );

  const frame = (now: number): void => {
    try {
      camera.update();
      renderer.render();
    } catch (error) {
      profiler.reportError(error);
    } finally {
      profiler.tick(now);
      requestAnimationFrame(frame);
    }
  };

  requestAnimationFrame(frame);
}

async function main(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>("#app");
  if (!canvas) {
    showFallback(new Error("未找到 #app canvas 元素"));
    return;
  }

  try {
    const gpu = await initWebGPU(canvas);
    startRenderLoop(canvas, gpu);
  } catch (error) {
    showFallback(error);
  }
}

void main();