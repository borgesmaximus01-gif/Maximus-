import { separadorPensamento } from "./pensamento";
import { z } from "./zod";

/**
 * IA que roda DENTRO do navegador (WebLLM + WebGPU): sem chave, sem conta, sem cartão e sem enviar a conversa a ninguém.
 * O modelo é baixado uma vez (Hugging Face) e fica no cache do navegador. Só funciona em aparelhos com WebGPU
 * (Chrome/Edge recentes no PC e no Android; Safari recente). Pequeno por natureza: raciocina menos que Groq/Gemini.
 */
export const MODELOS_LOCAIS = [
  { id: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC", nome: "Padrão (Qwen 1,5B)", baixar: "≈ 1 GB", memoria: "≈ 1,6 GB de memória de vídeo", pensa: false, nota: "Bom em português e contas simples; roda na maioria dos celulares novos." },
  { id: "Qwen2.5-3B-Instruct-q4f16_1-MLC", nome: "Forte (Qwen 3B)", baixar: "≈ 2 GB", memoria: "≈ 2,5 GB de memória de vídeo", pensa: false, nota: "Responde melhor; pede PC ou celular topo de linha." },
  { id: "Qwen3-4B-q4f16_1-MLC", nome: "Raciocínio (Qwen3 4B)", baixar: "≈ 2,3 GB", memoria: "≈ 3,4 GB de memória de vídeo", pensa: true, nota: "Pensa antes de responder (o pensamento aparece em “Como o MAXIMUS pensou”): bem melhor em contas e lógica, mas demora mais." },
  { id: "Qwen3-8B-q4f16_1-MLC", nome: "Máximo (Qwen3 8B)", baixar: "≈ 4,5 GB", memoria: "≈ 5,7 GB de memória de vídeo", pensa: true, nota: "O mais capaz que cabe no navegador; só em PC com placa de vídeo boa." },
  { id: "Llama-3.2-1B-Instruct-q4f16_1-MLC", nome: "Leve (Llama 1B)", baixar: "≈ 0,8 GB", memoria: "≈ 0,9 GB de memória de vídeo", pensa: false, nota: "Mais rápido, mas erra mais e escreve pior em português." },
] as const;
export type ModeloLocalId = (typeof MODELOS_LOCAIS)[number]["id"];
export const MODELO_LOCAL_PADRAO: ModeloLocalId = MODELOS_LOCAIS[0].id;

const CHAVE = "maximus.cerebrolocal.v1";
const Local = z.object({ modelo: z.enum(MODELOS_LOCAIS.map((m) => m.id) as [ModeloLocalId, ...ModeloLocalId[]]) }).strict();
export type LocalCfg = z.infer<typeof Local>;

export function lerLocal(): LocalCfg | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const p = Local.safeParse(JSON.parse(localStorage.getItem(CHAVE) ?? "null"));
    return p.success ? p.data : null;
  } catch {
    return null;
  }
}
export function salvarLocal(modelo: ModeloLocalId): boolean {
  const p = Local.safeParse({ modelo });
  if (!p.success) return false;
  localStorage.setItem(CHAVE, JSON.stringify(p.data));
  return true;
}
export function removerLocal() {
  try {
    localStorage.removeItem(CHAVE);
  } catch {
    /* ignore */
  }
}

export const webgpuSuportado = () => typeof navigator !== "undefined" && "gpu" in navigator;

/* ------------------------------------------------------------------ motor (um só por página) */
type Motor = import("@mlc-ai/web-llm").MLCEngineInterface;
let motor: { id: string; p: Promise<Motor> } | null = null;

/** Carrega (baixa na primeira vez) o modelo. `onProgresso` recebe 0..1 e um texto curto. */
export function prepararLocal(id: ModeloLocalId, onProgresso?: (frac: number, texto: string) => void): Promise<Motor> {
  if (motor && motor.id === id) return motor.p;
  descarregarLocal();
  const p = (async () => {
    if (!webgpuSuportado()) throw new Error("Este navegador não tem WebGPU.");
    const { CreateWebWorkerMLCEngine } = await import("@mlc-ai/web-llm");
    const worker = new Worker(new URL("./llmlocal.worker.ts", import.meta.url), { type: "module" });
    try {
      return await CreateWebWorkerMLCEngine(worker, id, { initProgressCallback: (r) => onProgresso?.(r.progress, r.text) });
    } catch (e) {
      worker.terminate();
      throw e;
    }
  })();
  motor = { id, p };
  p.catch(() => {
    if (motor?.p === p) motor = null; // permite tentar de novo
  });
  return p;
}

export function descarregarLocal() {
  const m = motor;
  motor = null;
  void m?.p.then((e) => e.unload()).catch(() => {});
}

export async function modeloBaixado(id: ModeloLocalId): Promise<boolean> {
  try {
    const { hasModelInCache } = await import("@mlc-ai/web-llm");
    return await hasModelInCache(id);
  } catch {
    return false;
  }
}

export async function apagarModelo(id: ModeloLocalId) {
  descarregarLocal();
  const { deleteModelAllInfoInCache } = await import("@mlc-ai/web-llm");
  await deleteModelAllInfoInCache(id);
}

/** Pede a resposta em fluxo. Devolve só a resposta (sem o pensamento); `onDelta` recebe a resposta e `onPensa` o pensamento. */
export async function gerarLocal(
  id: ModeloLocalId,
  mensagens: { role: "system" | "user" | "assistant"; content: string }[],
  onDelta: (s: string) => void,
  signal?: AbortSignal,
  onProgresso?: (f: number, t: string) => void,
  onPensa?: (s: string) => void,
): Promise<string> {
  const e = await prepararLocal(id, onProgresso);
  const pensa = MODELOS_LOCAIS.find((m) => m.id === id)?.pensa ?? false;
  const aoCancelar = () => void e.interruptGenerate();
  signal?.addEventListener("abort", aoCancelar, { once: true });
  const sep = separadorPensamento();
  let texto = "";
  let vistos = 0;
  const trata = (ps: ReturnType<typeof sep.push>) => {
    for (const p of ps) {
      if (p.k === "r") onPensa?.(p.s);
      else {
        texto += p.s;
        onDelta(p.s);
      }
    }
  };
  try {
    // Quem pensa gasta boa parte do limite no pensamento: precisa de mais espaço (a memória do modelo é de 4 mil tokens).
    const it = await e.chat.completions.create({ messages: mensagens, stream: true, temperature: pensa ? 0.6 : 0.4, max_tokens: pensa ? 2000 : 800 });
    for await (const c of it) {
      const d = c.choices[0]?.delta?.content;
      if (d) {
        vistos += d.length;
        trata(sep.push(d));
      }
      if (texto.length > 4000 || vistos > 24000) {
        void e.interruptGenerate();
        break;
      }
    }
    trata(sep.fim());
  } finally {
    signal?.removeEventListener("abort", aoCancelar);
  }
  return texto.trim();
}
