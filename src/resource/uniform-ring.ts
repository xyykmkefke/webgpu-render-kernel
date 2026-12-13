/**
 * Uniform 环形缓冲分配器。
 *
 * WebGPU 要求 uniform 动态偏移按 256 字节对齐，因此每次分配先对齐起点，
 * 再按对齐后的长度推进游标。reset() 在每帧开始时调用。
 */
export interface UniformRingAllocatorOptions {
  capacityBytes: number;
  /** 默认 256，需为正整数。 */
  alignment?: number;
}

export interface UniformRingStats {
  usedBytes: number;
  peakBytes: number;
  capacityBytes: number;
}

function alignUp(value: number, alignment: number): number {
  return Math.ceil(value / alignment) * alignment;
}

export class UniformRingAllocator {
  readonly capacityBytes: number;
  readonly alignment: number;

  private cursor = 0;
  private peak = 0;

  constructor(options: UniformRingAllocatorOptions) {
    if (!Number.isInteger(options.capacityBytes) || options.capacityBytes <= 0) {
      throw new Error("capacityBytes 必须为正整数");
    }
    const alignment = options.alignment ?? 256;
    if (!Number.isInteger(alignment) || alignment <= 0) {
      throw new Error("alignment 必须为正整数");
    }
    this.capacityBytes = options.capacityBytes;
    this.alignment = alignment;
  }

  /** 返回本次写入的字节偏移；容量不足时抛错。 */
  allocate(sizeBytes: number): number {
    if (!Number.isInteger(sizeBytes) || sizeBytes <= 0) {
      throw new Error("sizeBytes 必须为正整数");
    }

    const offset = alignUp(this.cursor, this.alignment);
    const next = offset + alignUp(sizeBytes, this.alignment);
    if (next > this.capacityBytes) {
      throw new Error(
        `Uniform 环形缓冲容量不足：需要 ${next} 字节，容量 ${this.capacityBytes} 字节`,
      );
    }

    this.cursor = next;
    this.peak = Math.max(this.peak, next);
    return offset;
  }

  reset(): void {
    this.cursor = 0;
  }

  get stats(): UniformRingStats {
    return {
      usedBytes: this.cursor,
      peakBytes: this.peak,
      capacityBytes: this.capacityBytes,
    };
  }
}

export interface UniformRingBufferOptions extends UniformRingAllocatorOptions {
  label?: string;
}

/**
 * 运行时可用的环形缓冲：在分配器之上持有真实 GPUBuffer，并负责 queue.writeBuffer。
 */
export class UniformRingBuffer {
  readonly allocator: UniformRingAllocator;
  readonly buffer: GPUBuffer;
  private readonly device: GPUDevice;

  constructor(device: GPUDevice, options: UniformRingBufferOptions) {
    this.device = device;
    this.allocator = new UniformRingAllocator(options);
    this.buffer = device.createBuffer({
      label: options.label ?? "uniform-ring",
      size: options.capacityBytes,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
  }

  write(data: ArrayBufferView<ArrayBuffer>): number {
    const offset = this.allocator.allocate(data.byteLength);
    this.device.queue.writeBuffer(this.buffer, offset, data);
    return offset;
  }

  reset(): void {
    this.allocator.reset();
  }

  destroy(): void {
    this.buffer.destroy();
  }
}