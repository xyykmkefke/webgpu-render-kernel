import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const assetsDir = "dist/assets";
const limitBytes = 120 * 1024;

const files = readdirSync(assetsDir).filter((name) => name.endsWith(".js"));
if (files.length === 0) {
  console.error("未找到 dist/assets 下的 JS 产物，请先执行 npm run build");
  process.exit(1);
}

let largest = 0;
let largestName = "";
for (const name of files) {
  const size = statSync(join(assetsDir, name)).size;
  if (size > largest) {
    largest = size;
    largestName = name;
  }
}

console.log(`bundle ${largestName}: ${(largest / 1024).toFixed(1)} KB (limit ${(limitBytes / 1024).toFixed(0)} KB)`);

if (largest > limitBytes) {
  console.error("bundle 体积超过阈值，请检查是否引入了意外依赖");
  process.exit(1);
}