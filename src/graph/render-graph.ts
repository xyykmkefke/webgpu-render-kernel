/**
 * 极简 Render Graph：按 Pass 的读写声明推导依赖并做稳定拓扑排序。
 *
 * 依赖规则（两遍扫描，允许声明乱序）：
 * - RAW：任一写 X 的 Pass 必须排在读 X 的 Pass 之前；
 * - WAW：同一资源的多个写入者按声明顺序串行。
 *
 * 若声明形成环，compile() 会抛错。
 */
export interface RenderPassNode {
  name: string;
  reads?: readonly string[];
  writes?: readonly string[];
  execute(): void;
}

export class RenderGraph {
  private readonly passes: RenderPassNode[] = [];

  add(pass: RenderPassNode): this {
    this.passes.push(pass);
    return this;
  }

  /** 返回拓扑排序后的 Pass 列表，不修改图本身。 */
  compile(): RenderPassNode[] {
    const count = this.passes.length;
    const writers = new Map<string, number[]>();
    const edges = new Map<number, Set<number>>();
    const inDegree = new Array<number>(count).fill(0);

    for (let index = 0; index < count; index += 1) {
      for (const resource of this.passes[index].writes ?? []) {
        const list = writers.get(resource) ?? [];
        list.push(index);
        writers.set(resource, list);
      }
    }

    const addEdge = (from: number, to: number): void => {
      if (from === to) {
        return;
      }
      const set = edges.get(from) ?? new Set<number>();
      if (set.has(to)) {
        return;
      }
      set.add(to);
      edges.set(from, set);
      inDegree[to] += 1;
    };

    for (let index = 0; index < count; index += 1) {
      const pass = this.passes[index];

      for (const resource of pass.reads ?? []) {
        for (const writer of writers.get(resource) ?? []) {
          addEdge(writer, index);
        }
      }

      for (const resource of pass.writes ?? []) {
        const previous = (writers.get(resource) ?? []).filter(
          (candidate) => candidate < index,
        );
        const last = previous[previous.length - 1];
        if (last !== undefined) {
          addEdge(last, index);
        }
      }
    }

    const ready: number[] = [];
    for (let index = 0; index < count; index += 1) {
      if (inDegree[index] === 0) {
        ready.push(index);
      }
    }
    ready.sort((a, b) => a - b);

    const order: RenderPassNode[] = [];
    while (ready.length > 0) {
      const index = ready.shift() as number;
      order.push(this.passes[index]);

      for (const next of edges.get(index) ?? []) {
        inDegree[next] -= 1;
        if (inDegree[next] === 0) {
          ready.push(next);
          ready.sort((a, b) => a - b);
        }
      }
    }

    if (order.length !== count) {
      const pending = this.passes
        .filter((pass) => !order.includes(pass))
        .map((pass) => pass.name)
        .join(", ");
      throw new Error(`RenderGraph 存在循环依赖：${pending}`);
    }

    return order;
  }

  execute(): void {
    for (const pass of this.compile()) {
      pass.execute();
    }
  }
}