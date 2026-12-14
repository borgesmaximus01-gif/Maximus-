// Copia o runtime do Pyodide (Python em WebAssembly, pacote npm `pyodide`) para public/pyodide/,
// para ser servido pelo próprio site (CSP 'self'): nada é carregado de CDN e o código roda isolado no navegador.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const origem = dirname(require.resolve("pyodide/package.json"));
const destino = join(process.cwd(), "public", "pyodide");
mkdirSync(destino, { recursive: true });
for (const f of ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"]) {
  const de = join(origem, f);
  if (!existsSync(de)) throw new Error(`Pyodide: arquivo ausente ${de}`);
  copyFileSync(de, join(destino, f));
}
console.log("Pyodide: runtime copiado para public/pyodide");

// O worker precisa ser módulo ES (o Pyodide recusa worker clássico, que é o que o empacotador do Next gera). Empacota o núcleo do sandbox à parte.
const { build } = await import("esbuild");
await build({ entryPoints: [join(process.cwd(), "src/lib/exec/exec.worker.ts")], bundle: true, format: "esm", platform: "browser", target: "es2022", outfile: join(destino, "exec.worker.mjs"), logLevel: "warning" });
console.log("Worker de execução empacotado em public/pyodide/exec.worker.mjs");
