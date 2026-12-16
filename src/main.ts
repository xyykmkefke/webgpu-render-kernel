import { initWebGPU } from "./core/device";
import type { WebGPUContext } from "./core/device";
import { createBoxGeometry } from "./geometry/box";
import { loadGltfMesh } from "./geometry/gltf";
import { resolveParticleCount, resolveParticleSpread } from "./particles/particle-buffer";
import { Profiler } from "./profiler/profiler";
import { FrameRenderer } from "./renderer/frame-renderer";
import { uploadGeometry } from "./renderer/mesh";
import { OrbitCamera } from "./scene/orbit-camera";
import { Scene } from "./scene/scene";
import { mat4 } from "wgpu-matrix";

interface KernelRuntime {
  canvas: HTMLCanvasElement;
  gpu: WebGPUContext;
  camera: OrbitCamera;
  scene: Scene;
  profiler: Profiler;
  renderer: FrameRenderer;
  particleCount: number;
  particleSpread: number;
}

declare global {
  interface Window {
    __kernelRuntime?: KernelRuntime;
  }
}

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

async function createDemoScene(device: GPUDevice, gltfUrl: string | null): Promise<Scene> {
  if (gltfUrl) {
    const mesh = await loadGltfMesh(device, gltfUrl);
    return new Scene().add(mesh);
  }

  const mesh = uploadGeometry(device, createBoxGeometry(1.0));
  const scene = new Scene();
  scene.add(mesh, new Float32Array(mat4.translation([-1.7, 0, 0])));
  scene.add(mesh, new Float32Array(mat4.translation([0, 0, 1.7])));
  scene.add(mesh, new Float32Array(mat4.translation([1.7, 0, 0])));
  return scene;
}

async function startRenderLoop(canvas: HTMLCanvasElement, gpu: WebGPUContext): Promise<void> {
  const search = window.location.search;
  const particleCount = resolveParticleCount(search);
  const particleSpread = resolveParticleSpread(search);
  const gltfUrl = new URLSearchParams(search).get("gltf");
  const resolutionParam = new URLSearchParams(search).get("resolution");
  const fixedResolution = resolutionParam
    ? resolutionParam.split("x").map((value) => Number(value))
    : null;

  const camera = new OrbitCamera({
    distance: 4,
    aspect: Math.max(1, canvas.clientWidth) / Math.max(1, canvas.clientHeight),
  });
  const scene = await createDemoScene(gpu.device, gltfUrl);
  const profiler = new Profiler(gpu.device);
  const renderer = new FrameRenderer(
    gpu,
    camera,
    scene,
    profiler,
    undefined,
    particleCount,
    particleSpread,
  );

  window.__kernelRuntime = {
    canvas,
    gpu,
    camera,
    scene,
    profiler,
    renderer,
    particleCount,
    particleSpread,
  };

  if (new URLSearchParams(search).get("panel") === "1") {
    const panel = document.createElement("div");
    panel.style.cssText =
      "position:fixed;right:12px;bottom:12px;padding:8px 10px;border-radius:8px;" +
      "background:rgba(0,0,0,.55);color:#cfe3ff;font:12px/1.6 ui-monospace,monospace;" +
      "white-space:pre;pointer-events:none;max-width:280px;";
    panel.textContent = [
      "P1 参数",
      `particles: ${particleCount}`,
      `spread: ${particleSpread}`,
      `gltf: ${gltfUrl ?? "程序化立方体"}`,
      `resolution: ${resolutionParam ?? "自适应窗口"}`,
    ].join("\n");
    document.body.appendChild(panel);
  }

  if (import.meta.hot) {
    import.meta.hot.accept("./renderer/frame-renderer", (module) => {
      const runtime = window.__kernelRuntime;
      if (!runtime || !module) {
        return;
      }
      const NextFrameRenderer = module.FrameRenderer as typeof FrameRenderer;
      const previous = runtime.renderer;
      runtime.renderer = new NextFrameRenderer(
        runtime.gpu,
        runtime.camera,
        runtime.scene,
        runtime.profiler,
        undefined,
        runtime.particleCount,
        runtime.particleSpread,
      );
      previous.destroy();
    });
  }

  const resize = (): void => {
    const dpr = window.devicePixelRatio || 1;
    let width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    let height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (
      fixedResolution &&
      fixedResolution.length === 2 &&
      fixedResolution.every((value) => Number.isFinite(value) && value > 0)
    ) {
      width = Math.floor(fixedResolution[0]);
      height = Math.floor(fixedResolution[1]);
      const aspect = width / height;
      const windowAspect = window.innerWidth / window.innerHeight;
      if (windowAspect > aspect) {
        canvas.style.height = "100vh";
        canvas.style.width = `${Math.round(window.innerHeight * aspect)}px`;
      } else {
        canvas.style.width = "100vw";
        canvas.style.height = `${Math.round(window.innerWidth / aspect)}px`;
      }
    } else {
      canvas.style.width = "100vw";
      canvas.style.height = "100vh";
    }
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
    const runtime = window.__kernelRuntime;
    if (!runtime) {
      return;
    }
    try {
      runtime.camera.update();
      runtime.renderer.render();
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
  if (window.__kernelRuntime) {
    return;
  }

  const canvas = document.querySelector<HTMLCanvasElement>("#app");
  if (!canvas) {
    showFallback(new Error("未找到 #app canvas 元素"));
    return;
  }

  try {
    const gpu = await initWebGPU(canvas);
    // GPU 设备丢失（驱动重置/切换）→ 明确提示，避免渲染静默卡死。
    gpu.device.lost.then((info) => {
      showFallback(new Error(`GPU 设备丢失（${info.reason}），请刷新页面`));
    });
    await startRenderLoop(canvas, gpu);
  } catch (error) {
    showFallback(error);
  }
}

void main();