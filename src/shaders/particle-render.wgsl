override PARTICLE_SCALE: f32 = 1.0;

struct Particle {
  position: vec3f,
  life: f32,
  velocity: vec3f,
  seed: f32,
}

struct Camera {
  viewProjection: mat4x4f,
  right: vec3f,
  up: vec3f,
}

@group(0) @binding(0) var<storage, read> particles: array<Particle>;
@group(0) @binding(1) var<storage, read> visibleList: array<u32>;
@group(0) @binding(2) var<uniform> camera: Camera;

struct VertexOutput {
  @builtin(position) position: vec4f,
  @location(0) color: vec3f,
  @location(1) localUV: vec2f,
  @location(2) lifeRatio: f32,
}

@vertex
fn vs(
  @builtin(vertex_index) vertexIndex: u32,
  @builtin(instance_index) instanceIndex: u32,
) -> VertexOutput {
  var corners = array<vec2f, 6>(
    vec2f(-1.0, -1.0),
    vec2f(1.0, -1.0),
    vec2f(1.0, 1.0),
    vec2f(-1.0, -1.0),
    vec2f(1.0, 1.0),
    vec2f(-1.0, 1.0),
  );

  let particleIndex = visibleList[instanceIndex];
  let particle = particles[particleIndex];
  let corner = corners[vertexIndex];
  let lifeRatio = clamp(particle.life / 4.0, 0.0, 1.0);
  let size = (0.015 + 0.03 * lifeRatio) * PARTICLE_SCALE;

  let world = particle.position
    + camera.right * corner.x * size
    + camera.up * corner.y * size;

  var output: VertexOutput;
  output.position = camera.viewProjection * vec4f(world, 1.0);
  output.color = mix(
    vec3f(1.0, 0.35, 0.75),
    vec3f(0.25, 0.65, 1.0),
    lifeRatio,
  );
  output.localUV = corner;
  output.lifeRatio = lifeRatio;
  return output;
}

@fragment
fn fs(input: VertexOutput) -> @location(0) vec4f {
  let distance = length(input.localUV);
  let circle = smoothstep(1.0, 0.15, distance);
  let fade = smoothstep(0.0, 0.2, input.lifeRatio);
  let alpha = circle * fade;
  return vec4f(input.color * alpha, alpha);
}