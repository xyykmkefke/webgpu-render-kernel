struct Particle {
  position: vec3f,
  life: f32,
  velocity: vec3f,
  seed: f32,
}

struct Frustum {
  planes: array<vec4f, 6>,
}

@group(0) @binding(0) var<storage, read> particles: array<Particle>;
@group(0) @binding(1) var<storage, read_write> visibleList: array<u32>;
@group(0) @binding(2) var<storage, read_write> counters: array<atomic<u32>>;
@group(0) @binding(3) var<uniform> frustum: Frustum;

const PARTICLE_RADIUS: f32 = 0.06;

@compute @workgroup_size(64)
fn cull(@builtin(global_invocation_id) id: vec3u) {
  let index = id.x;
  if (index >= arrayLength(&particles)) {
    return;
  }

  let position = particles[index].position;

  var visible = true;
  for (var planeIndex = 0; planeIndex < 6; planeIndex = planeIndex + 1) {
    let plane = frustum.planes[planeIndex];
    if (dot(plane.xyz, position) + plane.w < -PARTICLE_RADIUS) {
      visible = false;
    }
  }

  if (visible) {
    let slot = atomicAdd(&counters[0], 1u);
    visibleList[slot] = index;
  }
}