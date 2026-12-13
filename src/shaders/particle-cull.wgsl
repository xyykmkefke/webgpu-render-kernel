struct Particle {
  position: vec3f,
  life: f32,
  velocity: vec3f,
  seed: f32,
}

struct Camera {
  viewProjection: mat4x4f,
}

@group(0) @binding(0) var<storage, read> particles: array<Particle>;
@group(0) @binding(1) var<storage, read_write> visibleList: array<u32>;
@group(0) @binding(2) var<storage, read_write> counters: array<atomic<u32>>;
@group(0) @binding(3) var<uniform> camera: Camera;
@group(0) @binding(4) var<storage, read_write> debugPlanes: array<vec4f, 6>;

const PARTICLE_RADIUS: f32 = 0.06;

@compute @workgroup_size(64)
fn cull(@builtin(global_invocation_id) id: vec3u) {
  let index = id.x;
  if (index >= arrayLength(&particles)) {
    return;
  }

  let position = particles[index].position;
  let clip = camera.viewProjection * vec4f(position, 1.0);

  var visible = true;
  if (abs(clip.x) > clip.w + PARTICLE_RADIUS) {
    visible = false;
  }
  if (abs(clip.y) > clip.w + PARTICLE_RADIUS) {
    visible = false;
  }
  if (clip.z < -PARTICLE_RADIUS) {
    visible = false;
  }
  if (clip.z > clip.w + PARTICLE_RADIUS) {
    visible = false;
  }

  if (index == 0u) {
    let m = camera.viewProjection;
    debugPlanes[0] = vec4f(m[0][0], m[1][1], m[2][2], m[3][3]);
  }

  if (visible) {
    let slot = atomicAdd(&counters[0], 1u);
    visibleList[slot] = index;
  }
}