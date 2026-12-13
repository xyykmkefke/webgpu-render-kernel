export const FULLSCREEN_VERTEX = /* wgsl */ `
struct FullscreenOutput {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}

@vertex
fn fullscreenVertex(@builtin(vertex_index) index: u32) -> FullscreenOutput {
  var positions = array<vec2f, 3>(
    vec2f(-1.0, -1.0),
    vec2f(3.0, -1.0),
    vec2f(-1.0, 3.0),
  );
  var uvs = array<vec2f, 3>(
    vec2f(0.0, 1.0),
    vec2f(2.0, 1.0),
    vec2f(0.0, -1.0),
  );

  var output: FullscreenOutput;
  output.position = vec4f(positions[index], 0.0, 1.0);
  output.uv = uvs[index];
  return output;
}
`;

export interface FullscreenPipelineOptions {
  label: string;
  fragmentCode: string;
  format: GPUTextureFormat;
  entries: GPUBindGroupLayoutEntry[];
  /** 默认 "fs"。 */
  entryPoint?: string;
}

export interface FullscreenPipeline {
  pipeline: GPURenderPipeline;
  layout: GPUBindGroupLayout;
}

export function textureEntry(binding: number): GPUBindGroupLayoutEntry {
  return {
    binding,
    visibility: GPUShaderStage.FRAGMENT,
    texture: { sampleType: "float" },
  };
}

export function createFullscreenPipeline(
  device: GPUDevice,
  options: FullscreenPipelineOptions,
): FullscreenPipeline {
  const module = device.createShaderModule({
    label: options.label,
    code: `${FULLSCREEN_VERTEX}\n${options.fragmentCode}`,
  });

  const layout = device.createBindGroupLayout({
    label: `${options.label}-layout`,
    entries: options.entries,
  });

  const pipeline = device.createRenderPipeline({
    label: `${options.label}-pipeline`,
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: { module, entryPoint: "fullscreenVertex" },
    fragment: {
      module,
      entryPoint: options.entryPoint ?? "fs",
      targets: [{ format: options.format }],
    },
    primitive: { topology: "triangle-list" },
  });

  return { pipeline, layout };
}

export function drawFullscreen(
  encoder: GPUCommandEncoder,
  pipeline: GPURenderPipeline,
  bindGroup: GPUBindGroup,
  view: GPUTextureView,
): void {
  const pass = encoder.beginRenderPass({
    colorAttachments: [
      {
        view,
        clearValue: { r: 0, g: 0, b: 0, a: 1 },
        loadOp: "clear",
        storeOp: "store",
      },
    ],
  });
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, bindGroup);
  pass.draw(3);
  pass.end();
}