// Copia para public/voz/ o que a voz neural (Piper no navegador) buscaria em CDN: os .wasm do ONNX Runtime e o fonemizador do Piper.
// Assim o site serve tudo de si mesmo (CSP 'self') e cdnjs/jsDelivr ficam fora da política. Os pesos das vozes continuam vindo do Hugging Face.
import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const raiz = process.cwd();
const ort = join(raiz, "node_modules", "onnxruntime-web", "dist");
const piper = join(raiz, "node_modules", "@diffusionstudio", "piper-wasm", "build");
const destino = join(raiz, "public", "voz");
mkdirSync(join(destino, "ort"), { recursive: true });
let n = 0;
for (const f of readdirSync(ort).filter((x) => /^ort-wasm.*\.wasm$/.test(x) && !/training|jsep/.test(x))) (copyFileSync(join(ort, f), join(destino, "ort", f)), n++);
for (const f of ["piper_phonemize.wasm", "piper_phonemize.data"]) {
  const de = join(piper, f);
  if (!existsSync(de)) throw new Error(`Voz neural: arquivo ausente ${de}`);
  copyFileSync(de, join(destino, f));
  n++;
}
console.log(`Voz neural: ${n} arquivos copiados para public/voz`);
