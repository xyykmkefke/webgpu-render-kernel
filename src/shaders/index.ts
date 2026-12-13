import gbuffer from "./gbuffer.wgsl?raw";
import outline from "./outline.wgsl?raw";
import bloom from "./bloom.wgsl?raw";
import tonemap from "./tonemap.wgsl?raw";

/**
 * WGSL 源集中出口。Pass 构造时接收这里的字符串，
 * 热重载时由 main 重新构造 FrameRenderer 并传入新源。
 */
export interface ShaderSources {
  gbuffer: string;
  outline: string;
  bloom: string;
  tonemap: string;
}

export const defaultShaderSources: ShaderSources = {
  gbuffer,
  outline,
  bloom,
  tonemap,
};