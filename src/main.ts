import { initWebGPU } from "./core/device";
import type { WebGPUContext } from "./core/device";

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

function startRenderLoop(
  canvas: HTMLCanvasElement,
  gpu: WebGPUContext,
): void {
  const { device, gpuContext } = gpu;

  const resize = (): void => {
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  };
  resize();
  window.addEventListener("resize", resize);

  const start = performance.now();

  const frame = (): void => {
    resize();
    const t = (performance.now() - start) / 1000;
    const r = 0.5 + 0.5 * Math.sin(t * 1.0);
    const g = 0.5 + 0.5 * Math.sin(t * 1.3 + 2.1);
    const b = 0.5 + 0.5 * Math.sin(t * 1.7 + 4.2);

    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: gpuContext.getCurrentTexture().createView(),
          clearValue: { r, g, b, a: 1 },
          loadOp: "clear",
          storeOp: "store",
        },
      ],
    });
    pass.end();
    device.queue.submit([encoder.finish()]);

    requestAnimationFrame(frame);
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