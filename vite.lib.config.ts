import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    lib: {
      entry: resolve(process.cwd(), "src/index.ts"),
      name: "WebGPURenderKernel",
      fileName: "webgpu-render-kernel",
      formats: ["es"],
    },
    outDir: "dist-lib",
    emptyOutDir: true,
  },
});