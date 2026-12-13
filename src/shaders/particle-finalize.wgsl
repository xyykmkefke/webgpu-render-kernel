@group(0) @binding(0) var<storage, read_write> counters: array<atomic<u32>>;
@group(0) @binding(1) var<storage, read_write> indirect: array<u32>;

const VERTEX_COUNT: u32 = 6u;

@compute @workgroup_size(1)
fn finalize() {
  let instanceCount = atomicLoad(&counters[0]);
  indirect[0] = VERTEX_COUNT;
  indirect[1] = instanceCount;
  indirect[2] = 0u;
  indirect[3] = 0u;
}