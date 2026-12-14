import type { GpuPassTiming } from "./gpu-timer";

export interface ProfilerSnapshot {
  fps: number;
  cpuMs: number;
  cpuP95: number;
  cpuMax: number;
  gpuMs: number;
  gpuP95: number;
  gpuSupported: boolean;
  passes: GpuPassTiming[];
  particleVisible: number;
  particleTotal: number;
}

const MONOSPACE = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const NORMAL_COLOR = "#d7e6ff";
const NORMAL_BORDER = "rgba(120,170,255,.35)";
const ERROR_COLOR = "#ffb0b0";
const ERROR_BORDER = "rgba(255,120,120,.6)";

export class ProfilerOverlay {
  private readonly element: HTMLDivElement;

  constructor(parent: HTMLElement = document.body) {
    this.element = document.createElement("div");
    this.element.style.cssText =
      "position:fixed;top:12px;left:12px;z-index:2147483647;padding:8px 10px;" +
      "border-radius:8px;background:rgba(0,0,0,.62);" +
      `border:1px solid ${NORMAL_BORDER};min-width:190px;color:${NORMAL_COLOR};` +
      `font:12px/1.5 ${MONOSPACE};white-space:pre;pointer-events:none;` +
      "letter-spacing:.02em;";
    this.element.textContent = "Profiler 启动中…";
    parent.appendChild(this.element);
  }

  update(snapshot: ProfilerSnapshot): void {
    this.element.style.color = NORMAL_COLOR;
    this.element.style.borderColor = NORMAL_BORDER;

    const gpu = snapshot.gpuSupported
      ? `${snapshot.gpuMs.toFixed(2)} ms (p95 ${snapshot.gpuP95.toFixed(2)})`
      : "n/a (无 timestamp-query)";

    const lines = [
      `FPS  ${snapshot.fps.toFixed(1)}`,
      `CPU  ${snapshot.cpuMs.toFixed(2)} ms`,
      `P95  ${snapshot.cpuP95.toFixed(2)} ms`,
      `MAX  ${snapshot.cpuMax.toFixed(2)} ms`,
      `GPU  ${gpu}`,
    ];

    if (snapshot.particleTotal > 0) {
      lines.push(`CULL ${snapshot.particleVisible} / ${snapshot.particleTotal}`);
    }


    if (snapshot.gpuSupported) {
      for (const pass of snapshot.passes) {
        lines.push(`  ${pass.name.padEnd(15, " ")}${pass.ms.toFixed(2)}`);
      }
    }

    this.element.textContent = lines.join("\n");
  }

  showError(message: string): void {
    this.element.style.color = ERROR_COLOR;
    this.element.style.borderColor = ERROR_BORDER;
    this.element.textContent = `Profiler 错误\n${message}`;
  }

  destroy(): void {
    this.element.remove();
  }
}