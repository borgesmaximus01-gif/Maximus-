/* Prova dos motores locais NA SUA MÁQUINA (com Ollama, llama.cpp, vLLM ou SGLang rodando). Uso: npx tsx scripts/provar-motores.mts
 * Mede hardware real (CPU/RAM do sistema; VRAM via nvidia-smi quando existir), sonda os quatro motores nas portas padrão, conversa com cada um
 * que responder (streaming), mede latência e tokens/s (estimados) e mostra o ranking. Nada é enviado para fora do seu computador. */
import os from "node:os";
import { execFileSync } from "node:child_process";
import { MOTORES, sondarTodos, conversarNoMotor, medirMotor, ranquear, escolherMotor } from "../src/lib/motores/motores";

function gpuNvidia(): string {
  try { return execFileSync("nvidia-smi", ["--query-gpu=name,memory.total,memory.used", "--format=csv,noheader"], { encoding: "utf8", timeout: 4000 }).trim(); } catch { return "nvidia-smi não encontrado (sem GPU NVIDIA ou driver)"; }
}
const hw = { cpu: os.cpus()[0]?.model, nucleos: os.cpus().length, ramGB: Math.round((os.totalmem() / 2 ** 30) * 10) / 10, ramLivreGB: Math.round((os.freemem() / 2 ** 30) * 10) / 10, gpu: gpuNvidia() };
console.log("HARDWARE", JSON.stringify(hw));
const sond = await sondarTodos();
for (const s of sond) console.log("SONDA", s.id, s.disponivel ? `ok em ${s.ms} ms, modelos: ${s.modelos.slice(0, 5).join(", ") || "(nenhum)"}` : `indisponível: ${s.erro}`);
const vivos = sond.filter((s) => s.disponivel && s.modelos.length);
if (!vivos.length) {
  console.log("\nNenhum motor respondeu. Como subir um:");
  for (const m of MOTORES) console.log(` - ${m.nome}: ${m.ajuda}`);
  process.exit(1);
}
const medidas = [];
for (const s of vivos) {
  const modelo = s.modelos[0];
  let trecho = "";
  const t = await conversarNoMotor(s.id, modelo, [{ role: "user", content: "Responda só com a palavra: pronto" }], (d) => (trecho += d));
  console.log("CONVERSA", s.id, modelo, JSON.stringify(t.slice(0, 80)), `(${trecho.length} caracteres em streaming)`);
  medidas.push(await medirMotor(s.id, modelo));
}
console.log("RANKING", JSON.stringify(ranquear(medidas).map((m) => ({ motor: m.motor, modelo: m.modelo, ok: m.ok, primeiroMs: m.msPrimeiro, totalMs: m.msTotal, tokPorSegEst: m.tokPorSeg }))));
// fallback: pretende que o primeiro motor foi desligado e mostra para quem o roteador troca
const ordem = vivos.map((s) => s.id);
if (ordem.length > 1) {
  const sem = sond.map((s) => (s.id === ordem[0] ? { ...s, disponivel: false, erro: "desligado no teste" } : s));
  console.log("FALLBACK", JSON.stringify(escolherMotor({ ordem, modelos: {} }, sem, false)));
} else console.log("FALLBACK não testado: só um motor ligado (ligue dois para provar a troca).");
