struct Camera {
  viewProjection: mat4x4f,
  eye: vec3f,
  _pad: f32,
}

@group(0) @binding(0) var<uniform> camera: Camera;

struct VertexOutput {
  @builtin(position) position: vec4f,
  @location(0) normal: vec3f,
  @location(1) worldPosition: vec3f,
}

@vertex
fn vs(
  @location(0) position: vec3f,
  @location(1) normal: vec3f,
) -> VertexOutput {
  var output: VertexOutput;
  output.position = camera.viewProjection * vec4f(position, 1.0);
  output.normal = normal;
  output.worldPosition = position;
  return output;
}

@fragment
fn fs(input: VertexOutput) -> @location(0) vec4f {
  let n = normalize(input.normal);
  let lightDirection = normalize(vec3f(0.6, 1.0, 0.8));
  let diffuse = max(dot(n, lightDirection), 0.0);

  let viewDirection = normalize(camera.eye - input.worldPosition);
  let rim = pow(1.0 - max(dot(n, viewDirection), 0.0), 2.0);

  let baseColor = vec3f(0.42, 0.68, 1.0);
  let rimColor = vec3f(0.35, 0.55, 0.95);
  let color = baseColor * (0.18 + 0.82 * diffuse) + rimColor * rim * 0.35;

  return vec4f(color, 1.0);
}