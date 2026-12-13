/**
 * GPU Pass 计时：基于 timestamp-query。
 *
 * 每帧在 encoder 上写入起止时间戳并 resolve 到回读缓冲；
 * poll() 在下一帧异步读取，避免阻塞渲染循环。
 * 不支持 timestamp-query 时整体降级为空操作。
 */
const QUERY_COUNT = 2;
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
 * 但规范与倍浏览器已支持，这里做局部类型补全，避免全局污染。
 */
interface TimestampCommandEncoder extends GPUCommandEncoder {
  writeTimestamp(querySet: GPUQuerySet, queryIndex: number): void;
}

export class GpuTimer {
  readonly supported: boolean;

  private readonly device: GPUDevice;
  private querySet: GPUQuerySet | null = null;
  private resolveBuffer: GPUBuffer | null = null;
  private readbackBuffer: GPUBuffer | null = null;
  private pending = false;
  private latestMs = 0;

  constructor(device: GPUDevice) {
    this.device = device;
    this.supported = device.features.has("timestamp-query") && supportsTimestampApi();
    if (!this.supported) {
      return;
    }

    this.querySet = device.createQuerySet({
      label: "frame-timestamps",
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

  begin(encoder: GPUCommandEncoder): void {
    if (!this.querySet) {
      return;
    }
    (encoder as TimestampCommandEncoder).writeTimestamp(this.querySet, 0);
  }

  end(encoder: GPUCommandEncoder): void {
    const { querySet, resolveBuffer, readbackBuffer } = this;
    if (!querySet || !resolveBuffer || !readbackBuffer) {
      return;
    }
    const timestampEncoder = encoder as TimestampCommandEncoder;
    timestampEncoder.writeTimestamp(querySet, 1);
    timestampEncoder.resolveQuerySet(querySet, 0, QUERY_COUNT, resolveBuffer, 0);
    timestampEncoder.copyBufferToBuffer(resolveBuffer, 0, readbackBuffer, 0, TIMESTAMP_BYTES);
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
      if (values.length >= QUERY_COUNT && values[1] > values[0]) {
        this.latestMs = Number(values[1] - values[0]) / 1e6;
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
}