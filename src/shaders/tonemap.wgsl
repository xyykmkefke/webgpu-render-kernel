@group(0) @binding(0) var colorTexture: texture_2d<f32>;
@group(0) @binding(1) var bloomTexture: texture_2d<f32>;

const BLOOM_STRENGTH: f32 = 0.35;

fn acesFilm(x: vec3f) -> vec3f {
  let a = 2.51;
  let b = 0.03;
  let c = 2.43;
  let d = 0.59;
  let e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), vec3f(0.0), vec3f(1.0));
}

@fragment
fn fs(input: FullscreenOutput) -> @location(0) vec4f {
  let colorDimensions = vec2i(textureDimensions(colorTexture));
  let colorCoord = clamp(
    vec2i(input.uv * vec2f(colorDimensions)),
    vec2i(0),
    colorDimensions - 1,
  );
  let color = textureLoad(colorTexture, colorCoord, 0).rgb;

  let bloomDimensions = vec2i(textureDimensions(bloomTexture));
  let bloomCoord = clamp(
    vec2i(input.uv * vec2f(bloomDimensions)),
    vec2i(0),
    bloomDimensions - 1,
  );
  let bloom = textureLoad(bloomTexture, bloomCoord, 0).rgb;

  let hdr = color + bloom * BLOOM_STRENGTH;
  let mapped = acesFilm(hdr);
  let gamma = pow(mapped, vec3f(1.0 / 2.2));
  return vec4f(gamma, 1.0);
}