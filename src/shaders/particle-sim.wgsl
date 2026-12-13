struct Particle {
  position: vec3f,
  life: f32,
  velocity: vec3f,
  seed: f32,
}

struct SimParams {
  dt: f32,
  time: f32,
  spread: f32,
  _pad: f32,
}

@group(0) @binding(0) var<storage, read> particlesIn: array<Particle>;
@group(0) @binding(1) var<storage, read_write> particlesOut: array<Particle>;
@group(0) @binding(2) var<uniform> params: SimParams;

fn hash(value: f32) -> f32 {
  let raw = sin(value * 12.9898) * 43758.5453;
  return fract(raw);
}

@compute @workgroup_size(64)
fn update(@builtin(global_invocation_id) id: vec3u) {
  let index = id.x;
  if (index >= arrayLength(&particlesIn)) {
    return;
  }

  var particle = particlesIn[index];

  let flow = vec3f(
    sin(particle.position.y * 1.7 + params.time * 0.9),
    sin(particle.position.z * 1.3 + params.time * 0.7),
    sin(particle.position.x * 1.1 + params.time * 1.1),
  );

  particle.velocity += flow * params.dt * 0.6;
  particle.velocity *= 0.985;
  particle.position += particle.velocity * params.dt;
  particle.life -= params.dt;

  if (particle.life <= 0.0) {
    let seed = params.time + particle.seed;
    let angleA = hash(seed) * 6.2831853;
    let angleB = hash(seed + 17.0) * 3.1415926;
    let maxRadius = max(params.spread - 0.4, 0.1);
    let radius = 0.4 + hash(seed + 31.0) * maxRadius;
    let sinB = sin(angleB);

    particle.position = vec3f(
      radius * sinB * cos(angleA),
      radius * cos(angleB),
      radius * sinB * sin(angleA),
    );
    particle.velocity = vec3f(0.0);
    particle.life = 1.5 + hash(seed + 47.0) * 3.0;
  }

  particlesOut[index] = particle;
}