export interface WebGPUContext {
  device: GPUDevice;
  gpuContext: GPUCanvasContext;
  format: GPUTextureFormat;
  canvas: HTMLCanvasElement;
}

export async function initWebGPU(canvas: HTMLCanvasElement): Promise<WebGPUContext> {
  if (!navigator.gpu) {
    throw new Error("当前浏览器不支持 WebGPU（navigator.gpu 不可用）");
  }

  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) {
    throw new Error("未获取到 GPUAdapter，可能缺少可用 GPU");
  }

  const requiredFeatures: GPUFeatureName[] = [];
  if (adapter.features.has("timestamp-query")) {
    requiredFeatures.push("timestamp-query");
  }

  const device = await adapter.requestDevice({ requiredFeatures });

  const gpuContext = canvas.getContext("webgpu");
  if (!gpuContext) {
    throw new Error("无法获取 WebGPU 画布上下文");
  }

  const format = navigator.gpu.getPreferredCanvasFormat();
  gpuContext.configure({
    device,
    format,
    alphaMode: "premultiplied",
  });

  return { device, gpuContext, format, canvas };
}