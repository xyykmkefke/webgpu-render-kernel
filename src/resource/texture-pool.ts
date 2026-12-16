/**
 * 瞬态纹理池：按描述符复用同一纹理对象，避免每帧 createTexture 触发 GC 与显存抖动。
 *
 * 生命周期约定：
 * - acquire() 取得纹理并增加引用计数；
 * - release() 递减，归零后回到空闲池；
 * - endFrame() 强制归还本帧仍被持有的纹理，并返回泄漏数量（调用方应断言为 0）。
 */
export interface TransientTextureDescriptor {
  width: number;
  height: number;
  format: GPUTextureFormat;
  sampleCount?: number;
  usage?: GPUTextureUsageFlags;
  mipLevelCount?: number;
}

export interface TexturePoolStats {
  created: number;
  reused: number;
  free: number;
  live: number;
}

const DEFAULT_USAGE =
  typeof GPUTextureUsage !== "undefined"
    ? GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING
    : 0x10 | 0x4;

function textureKey(desc: TransientTextureDescriptor): string {
  return [
    desc.width,
    desc.height,
    desc.format,
    desc.sampleCount ?? 1,
    desc.usage ?? DEFAULT_USAGE,
    desc.mipLevelCount ?? 1,
  ].join("x");
}

export interface TexturePoolOptions {
  /** 每个描述符 key 的空闲纹理缓存上限，超出则销毁最旧（防 resize 后显存单调增长）。默认 4。 */
  maxFreePerKey?: number;
}

export class TransientTexturePool {
  private readonly device: GPUDevice;
  private readonly free = new Map<string, GPUTexture[]>();
  private readonly keyOf = new Map<GPUTexture, string>();
  private readonly refCount = new Map<GPUTexture, number>();
  private readonly maxFreePerKey: number;
  private createdCount = 0;
  private reusedCount = 0;

  constructor(device: GPUDevice, options: TexturePoolOptions = {}) {
    this.device = device;
    this.maxFreePerKey = Math.max(0, options.maxFreePerKey ?? 4);
  }

  acquire(desc: TransientTextureDescriptor): GPUTexture {
    const key = textureKey(desc);
    const bucket = this.free.get(key);
    const reused = bucket?.pop();

    const texture =
      reused ??
      this.device.createTexture({
        size: { width: desc.width, height: desc.height },
        format: desc.format,
        sampleCount: desc.sampleCount ?? 1,
        usage: desc.usage ?? DEFAULT_USAGE,
        mipLevelCount: desc.mipLevelCount ?? 1,
      });

    if (reused) {
      this.reusedCount += 1;
    } else {
      this.createdCount += 1;
    }

    this.keyOf.set(texture, key);
    this.refCount.set(texture, (this.refCount.get(texture) ?? 0) + 1);
    return texture;
  }

  release(texture: GPUTexture): void {
    const current = this.refCount.get(texture);
    if (current === undefined) {
      throw new Error("TransientTexturePool.release() 收到从未 acquire 的纹理");
    }
    if (current > 1) {
      this.refCount.set(texture, current - 1);
      return;
    }
    this.refCount.delete(texture);
    this.recycle(texture);
  }

  /** 归还本帧仍被持有的纹理；返回泄漏数量，正常应为 0。 */
  endFrame(): number {
    const leaked = this.refCount.size;
    for (const texture of this.refCount.keys()) {
      this.recycle(texture);
    }
    this.refCount.clear();
    return leaked;
  }

  get stats(): TexturePoolStats {
    let free = 0;
    for (const bucket of this.free.values()) {
      free += bucket.length;
    }
    return {
      created: this.createdCount,
      reused: this.reusedCount,
      free,
      live: this.refCount.size,
    };
  }

  private recycle(texture: GPUTexture): void {
    const key = this.keyOf.get(texture);
    if (key === undefined) {
      return;
    }
    const bucket = this.free.get(key) ?? [];
    bucket.push(texture);
    // 超出每个 key 的缓存上限则销毁最旧，避免 resize / 换描述符后显存单调增长。
    while (bucket.length > this.maxFreePerKey) {
      const oldest = bucket.shift();
      oldest?.destroy();
    }
    this.free.set(key, bucket);
  }

  /** 销毁池内全部纹理，用于热重载或页面卸载。 */
  destroyAll(): void {
    for (const bucket of this.free.values()) {
      for (const texture of bucket) {
        texture.destroy();
      }
    }
    this.free.clear();
    for (const texture of this.refCount.keys()) {
      texture.destroy();
    }
    this.refCount.clear();
  }
}