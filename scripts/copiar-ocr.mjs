// Copia o OCR (tesseract.js, Apache-2.0) para public/ocr/, para ser servido pelo próprio site (CSP 'self'): nada vem de CDN.
// Núcleo WebAssembly (versões com e sem SIMD) e modelos de idioma português e inglês (pacotes npm @tesseract.js-data/*, "best_int").
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const raizPkg = (nome) => dirname(require.resolve(`${nome}/package.json`));
const destino = join(process.cwd(), "public", "ocr");
mkdirSync(join(destino, "core"), { recursive: true });
mkdirSync(join(destino, "lang"), { recursive: true });
const copia = (de, para) => {
  if (!existsSync(de)) throw new Error(`OCR: arquivo ausente ${de}`);
  copyFileSync(de, para);
};
copia(join(raizPkg("tesseract.js"), "dist", "worker.min.js"), join(destino, "worker.min.js"));
for (const f of ["tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js"]) copia(join(raizPkg("tesseract.js-core"), f), join(destino, "core", f));
for (const l of ["por", "eng"]) copia(join(raizPkg(`@tesseract.js-data/${l}`), "4.0.0_best_int", `${l}.traineddata.gz`), join(destino, "lang", `${l}.traineddata.gz`));
console.log("OCR: núcleo e idiomas (por, eng) copiados para public/ocr");
