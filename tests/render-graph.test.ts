import { describe, expect, it } from "vitest";
import { RenderGraph } from "../src/graph/render-graph";
import type { RenderPassNode } from "../src/graph/render-graph";

function pass(
  name: string,
  reads: readonly string[],
  writes: readonly string[],
): RenderPassNode & { executed: number } {
  const node = {
    name,
    reads,
    writes,
    executed: 0,
    execute() {
      node.executed += 1;
    },
  };
  return node;
}

describe("RenderGraph", () => {
  it("RAW 依赖让写入者排在读取者之前", () => {
    const read = pass("read", ["gbuffer"], []);
    const write = pass("write", [], ["gbuffer"]);
    const graph = new RenderGraph().add(read).add(write);

    expect(graph.compile().map((node) => node.name)).toEqual(["write", "read"]);
  });

  it("无依赖的 Pass 保持声明顺序", () => {
    const a = pass("a", [], ["x"]);
    const b = pass("b", [], ["y"]);
    const c = pass("c", ["x"], []);

    const order = new RenderGraph().add(a).add(b).add(c).compile();

    expect(order.map((node) => node.name)).toEqual(["a", "b", "c"]);
  });

  it("同一资源的多个写入者按声明顺序串行", () => {
    const first = pass("first", [], ["target"]);
    const second = pass("second", [], ["target"]);
    const reader = pass("reader", ["target"], []);

    const order = new RenderGraph().add(first).add(second).add(reader).compile();

    expect(order.map((node) => node.name)).toEqual(["first", "second", "reader"]);
  });

  it("execute 按拓扑序调用每个 Pass 一次", () => {
    const write = pass("write", [], ["hdr"]);
    const read = pass("read", ["hdr"], []);

    new RenderGraph().add(read).add(write).execute();

    expect(write.executed).toBe(1);
    expect(read.executed).toBe(1);
  });
});