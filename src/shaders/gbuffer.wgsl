struct Camera {
  viewProjection: mat4x4f,
  eye: vec3f,
  _pad: f32,
}

struct Model {
  model: mat4x4f,
  normalMatrix: mat4x4f,
}

@group(0) @binding(0) var<uniform> camera: Camera;
@group(1) @binding(0) var<uniform> model: Model;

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
  let worldPosition = model.model * vec4f(position, 1.0);

  var output: VertexOutput;
  output.position = camera.viewProjection * worldPosition;
  output.normal = normalize((model.normalMatrix * vec4f(normal, 0.0)).xyz);
  output.worldPosition = worldPosition.xyz;
  return output;
}

struct GBufferOutput {
  @location(0) albedo: vec4f,
  @location(1) normalDepth: vec4f,
}

@fragment
fn fs(input: VertexOutput) -> GBufferOutput {
  let n = normalize(input.normal);
  let lightDirection = normalize(vec3f(0.6, 1.0, 0.8));
  let diffuse = max(dot(n, lightDirection), 0.0);

  let viewDirection = normalize(camera.eye - input.worldPosition);
  let rim = pow(1.0 - max(dot(n, viewDirection), 0.0), 2.0);

  let baseColor = vec3f(0.42, 0.68, 1.0);
  let rimColor = vec3f(0.35, 0.55, 0.95);
  let albedo = baseColor * (0.18 + 0.82 * diffuse) + rimColor * rim * 0.35;

  let depth = clamp(distance(camera.eye, input.worldPosition) / 50.0, 0.0, 1.0);

  var output: GBufferOutput;
  output.albedo = vec4f(albedo, 1.0);
  output.normalDepth = vec4f(n * 0.5 + 0.5, depth);
  return output;
}