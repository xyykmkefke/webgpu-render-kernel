/**
 * GPU 逐 Pass 计时：基于 timestamp-query。
 *
 * 每个 Pass 占用一对时间戳，帧末统一 resolve + 回读；
 * poll() 在下一帧异步读取，避免阻塞渲染循环。
 * 不支持 timestamp-query 时整体降级为空操作。
 */
const MAX_PASSES = 16;
const QUERY_COUNT = MAX_PASSES * 2;
const TIMESTAMP_BYTES = QUERY_COUNT * 8;

function supportsTimestampApi(): boolean {
  return (
    typeof GPUCommandEncoder !== "undefined" &&
    typeof (GPUCommandEncoder.prototype as { writeTimestamp?: unknown }).writeTimestamp ===
      "function"
  );
}

/**
 * 当前 @webgpu/types 版本尚未声明 GPUCommandEncoder.writeTimestamp，
 * 但规范与浏览器已支持，这里做局部类型补全，避免全局污染。
 */
interface TimestampCommandEncoder extends GPUCommandEncoder {
  writeTimestamp(querySet: GPUQuerySet, queryIndex: number): void;
}

export interface GpuPassTiming {
  name: string;
  ms: number;
}

export class GpuTimer {
  readonly supported: boolean;

  private readonly device: GPUDevice;
  private querySet: GPUQuerySet | null = null;
  private resolveBuffer: GPUBuffer | null = null;
  private readbackBuffer: GPUBuffer | null = null;
  private pending = false;
  private latestMs = 0;
  private readonly gpuWindow: number[] = [];
  private readonly passIndices = new Map<string, number>();
  private readonly durations = new Map<string, number>();

  constructor(device: GPUDevice) {
    this.device = device;
    this.supported = device.features.has("timestamp-query") && supportsTimestampApi();
    if (!this.supported) {
      return;
    }

    this.querySet = device.createQuerySet({
      label: "pass-timestamps",
      type: "timestamp",
      count: QUERY_COUNT,
    });
    this.resolveBuffer = device.createBuffer({
      label: "timestamp-resolve",
      size: TIMESTAMP_BYTES,
      usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC,
    });
    this.readbackBuffer = device.createBuffer({
      label: "timestamp-readback",
      size: TIMESTAMP_BYTES,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
  }

  beginPass(encoder: GPUCommandEncoder, name: string): void {
    if (!this.querySet) {
      return;
    }
    const index = this.ensurePass(name);
    if (index === null) {
      return;
    }
    (encoder as TimestampCommandEncoder).writeTimestamp(this.querySet, index * 2);
  }

  endPass(encoder: GPUCommandEncoder, name: string): void {
    const index = this.passIndices.get(name);
    if (index === undefined || !this.querySet) {
      return;
    }
    (encoder as TimestampCommandEncoder).writeTimestamp(this.querySet, index * 2 + 1);
  }

  finish(encoder: GPUCommandEncoder): void {
    const { querySet, resolveBuffer, readbackBuffer } = this;
    if (!querySet || !resolveBuffer || !readbackBuffer || this.pending) {
      return;
    }
    encoder.resolveQuerySet(querySet, 0, QUERY_COUNT, resolveBuffer, 0);
    encoder.copyBufferToBuffer(resolveBuffer, 0, readbackBuffer, 0, TIMESTAMP_BYTES);
  }

  async poll(): Promise<void> {
    const buffer = this.readbackBuffer;
    if (!buffer || this.pending) {
      return;
    }

    this.pending = true;
    try {
      await buffer.mapAsync(GPUMapMode.READ);
      const values = new BigUint64Array(buffer.getMappedRange().slice(0));
      buffer.unmap();

      let total = 0;
      for (const [name, index] of this.passIndices) {
        const startIndex = index * 2;
        if (startIndex + 1 >= values.length) {
          continue;
        }
        const start = values[startIndex];
        const end = values[startIndex + 1];
        if (end > start) {
          const ms = Number(end - start) / 1e6;
          this.durations.set(name, ms);
          total += ms;
        }
      }
      this.latestMs = total;
      if (total > 0) {
        this.gpuWindow.push(total);
        if (this.gpuWindow.length > 120) {
          this.gpuWindow.shift();
        }
      }
    } catch {
      // device lost 或映射中断时忽略本次采样，保留上一次有效值。
    } finally {
      this.pending = false;
    }
  }

  get ms(): number {
    return this.latestMs;
  }

  get p95(): number {
    if (this.gpuWindow.length === 0) {
      return 0;
    }
    const sorted = [...this.gpuWindow].sort((a, b) => a - b);
    const index = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
    return sorted[index];
  }

  get passes(): GpuPassTiming[] {
    return [...this.passIndices.entries()].map(([name]) => ({
      name,
      ms: this.durations.get(name) ?? 0,
    }));
  }

  private ensurePass(name: string): number | null {
    const existing = this.passIndices.get(name);
    if (existing !== undefined) {
      return existing;
    }
    if (this.passIndices.size >= MAX_PASSES) {
      return null;
    }
    const index = this.passIndices.size;
    this.passIndices.set(name, index);
    return index;
  }
}