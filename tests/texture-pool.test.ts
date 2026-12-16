import { describe, expect, it } from "vitest";
import { TransientTexturePool } from "../src/resource/texture-pool";
import type { TransientTextureDescriptor } from "../src/resource/texture-pool";

function createFakeDevice(): GPUDevice {
  let sequence = 0;
  return {
    createTexture: (descriptor: GPUTextureDescriptor) => {
      sequence += 1;
      return { id: sequence, descriptor } as unknown as GPUTexture;
    },
  } as unknown as GPUDevice;
}

const base: TransientTextureDescriptor = {
  width: 1920,
  height: 1080,
  format: "rgba16float",
  usage: 0,
};

describe("TransientTexturePool", () => {
  it("同描述符释放后复用同一纹理对象", () => {
    const pool = new TransientTexturePool(createFakeDevice());

    const first = pool.acquire(base);
    pool.release(first);
    const second = pool.acquire(base);

    expect(second).toBe(first);
    expect(pool.stats.created).toBe(1);
    expect(pool.stats.reused).toBe(1);
  });

  it("不同尺寸创建新纹理", () => {
    const pool = new TransientTexturePool(createFakeDevice());

    const a = pool.acquire(base);
    const b = pool.acquire({ ...base, width: 960 });
    pool.release(a);
    pool.release(b);

    expect(a).not.toBe(b);
    expect(pool.stats.created).toBe(2);
    expect(pool.stats.free).toBe(2);
  });

  it("引用计数未归零时不回到空闲池", () => {
    const pool = new TransientTexturePool(createFakeDevice());

    const a = pool.acquire(base);
    pool.release(a);

    expect(pool.stats.live).toBe(0);
    expect(pool.stats.free).toBe(1);
  });

  it("endFrame 强制归还并返回泄漏数量", () => {
    const pool = new TransientTexturePool(createFakeDevice());

    pool.acquire(base);
    pool.acquire({ ...base, height: 540 });
    const leaked = pool.endFrame();

    expect(leaked).toBe(2);
    expect(pool.stats.live).toBe(0);
    expect(pool.stats.free).toBe(2);
  });

  it("release 未 acquire 的纹理抛错", () => {
    const pool = new TransientTexturePool(createFakeDevice());
    const stray = {} as GPUTexture;

    expect(() => pool.release(stray)).toThrow("从未 acquire");
  });

  it("空闲超过每 key 上限时销毁最旧纹理", () => {
    const destroyed: GPUTexture[] = [];
    const device = {
      createTexture: (descriptor: GPUTextureDescriptor) => {
        const tex = { descriptor, destroy: () => destroyed.push(tex) } as unknown as GPUTexture;
        return tex;
      },
    } as unknown as GPUDevice;
    const pool = new TransientTexturePool(device, { maxFreePerKey: 2 });

    const textures = [0, 1, 2].map(() => pool.acquire(base));
    textures.forEach((t) => pool.release(t));

    expect(pool.stats.free).toBe(2);
    expect(destroyed).toHaveLength(1);
    expect(destroyed[0]).toBe(textures[0]);
  });
});