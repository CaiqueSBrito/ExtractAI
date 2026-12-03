import { copyFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const target = join(root, "public", "ocr");
await mkdir(join(target, "lang"), { recursive: true });
for (const [from, to] of [
  ["tesseract.js/dist/worker.min.js", "worker.min.js"],
  [
    "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
    "tesseract-core-simd-lstm.wasm.js",
  ],
  [
    "tesseract.js-core/tesseract-core-simd-lstm.wasm",
    "tesseract-core-simd-lstm.wasm",
  ],
  [
    "@tesseract.js-data/eng/4.0.0/eng.traineddata.gz",
    "lang/eng.traineddata.gz",
  ],
])
  await copyFile(join(root, "node_modules", from), join(target, to));
