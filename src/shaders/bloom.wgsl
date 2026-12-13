@group(0) @binding(0) var sourceTexture: texture_2d<f32>;
@group(0) @binding(1) var highTexture: texture_2d<f32>;

const THRESHOLD: f32 = 0.75;

@fragment
fn bright(input: FullscreenOutput) -> @location(0) vec4f {
  let dims = vec2i(textureDimensions(sourceTexture));
  let coord = clamp(vec2i(input.uv * vec2f(dims)), vec2i(0), dims - 1);
  let color = textureLoad(sourceTexture, coord, 0).rgb;

  let brightness = max(color.r, max(color.g, color.b));
  let factor = smoothstep(THRESHOLD, THRESHOLD + 0.25, brightness);
  return vec4f(color * factor, 1.0);
}

@fragment
fn downsample(input: FullscreenOutput) -> @location(0) vec4f {
  let dims = vec2i(textureDimensions(sourceTexture));
  let base = vec2i(input.uv * vec2f(dims));

  let s0 = textureLoad(sourceTexture, clamp(base + vec2i(-1, -1), vec2i(0), dims - 1), 0).rgb;
  let s1 = textureLoad(sourceTexture, clamp(base + vec2i(1, -1), vec2i(0), dims - 1), 0).rgb;
  let s2 = textureLoad(sourceTexture, clamp(base + vec2i(-1, 1), vec2i(0), dims - 1), 0).rgb;
  let s3 = textureLoad(sourceTexture, clamp(base + vec2i(1, 1), vec2i(0), dims - 1), 0).rgb;

  return vec4f((s0 + s1 + s2 + s3) * 0.25, 1.0);
}

@fragment
fn upsample(input: FullscreenOutput) -> @location(0) vec4f {
  let lowDims = vec2i(textureDimensions(sourceTexture));
  let lowBase = vec2i(input.uv * vec2f(lowDims));

  let s0 = textureLoad(sourceTexture, clamp(lowBase + vec2i(-1, -1), vec2i(0), lowDims - 1), 0).rgb;
  let s1 = textureLoad(sourceTexture, clamp(lowBase + vec2i(1, -1), vec2i(0), lowDims - 1), 0).rgb;
  let s2 = textureLoad(sourceTexture, clamp(lowBase + vec2i(-1, 1), vec2i(0), lowDims - 1), 0).rgb;
  let s3 = textureLoad(sourceTexture, clamp(lowBase + vec2i(1, 1), vec2i(0), lowDims - 1), 0).rgb;
  let low = (s0 + s1 + s2 + s3) * 0.25;

  let highDims = vec2i(textureDimensions(highTexture));
  let highCoord = clamp(vec2i(input.uv * vec2f(highDims)), vec2i(0), highDims - 1);
  let high = textureLoad(highTexture, highCoord, 0).rgb;

  return vec4f(low + high, 1.0);
}