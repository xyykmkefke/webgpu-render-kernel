@group(0) @binding(0) var sceneTexture: texture_2d<f32>;
@group(0) @binding(1) var normalTexture: texture_2d<f32>;

@fragment
fn fs(input: FullscreenOutput) -> @location(0) vec4f {
  let dims = vec2i(textureDimensions(sceneTexture));
  let coord = clamp(vec2i(input.uv * vec2f(dims)), vec2i(0), dims - 1);
  let base = textureLoad(sceneTexture, coord, 0).rgb;
  let center = textureLoad(normalTexture, coord, 0).rgb;

  let offsets = array<vec2i, 8>(
    vec2i(-1, -1), vec2i(0, -1), vec2i(1, -1),
    vec2i(-1, 0), vec2i(1, 0),
    vec2i(-1, 1), vec2i(0, 1), vec2i(1, 1),
  );

  var edge = 0.0;
  for (var i = 0; i < 8; i = i + 1) {
    let sampleCoord = clamp(coord + offsets[i], vec2i(0), dims - 1);
    let sampled = textureLoad(normalTexture, sampleCoord, 0).rgb;
    edge = max(edge, length(sampled - center));
  }

  let outline = smoothstep(0.15, 0.4, edge);
  let color = mix(base, vec3f(0.02, 0.03, 0.05), outline * 0.85);
  return vec4f(color, 1.0);
}