// Copia o runtime WebAssembly do MediaPipe (pacote npm @mediapipe/tasks-vision) para public/,
// para ser servido pelo próprio site (CSP 'self'): nada é carregado de CDN.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const origem = join(dirname(require.resolve("@mediapipe/tasks-vision")), "wasm");
const destino = join(process.cwd(), "public", "mediapipe", "wasm");
mkdirSync(destino, { recursive: true });
for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) {
  const de = join(origem, f);
  if (!existsSync(de)) throw new Error(`MediaPipe: arquivo ausente ${de}`);
  copyFileSync(de, join(destino, f));
}
console.log("MediaPipe: runtime copiado para public/mediapipe/wasm");
