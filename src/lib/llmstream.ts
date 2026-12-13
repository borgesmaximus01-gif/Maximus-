/**
 * Leitura de respostas em fluxo (SSE) de um endpoint compatível com a API de chat da OpenAI.
 * O texto vem em `choices[0].delta.content`. Alguns provedores também enviam o raciocínio do modelo em
 * `delta.reasoning_content` ou `delta.reasoning`; quando vier, é repassado, quando não vier, não se inventa nada.
 */
import { ehChaveDoServidor, provedorDaBase, tentar } from "./orcamento";
import { ErroProvedor, SEM_CHAVE } from "./cerebroia";
import { semPensamento, separadorPensamento } from "./pensamento";

export type Pedaco = { k: "d" | "r"; s: string };
export type Cfg = { base: string; model: string; /** pedido de raciocínio profundo, no formato do provedor */ extra?: Record<string, unknown>; /** o túnel grátis (Cloudflare Quick Tunnel) não entrega SSE: pede a resposta inteira de uma vez */ semFluxo?: boolean; /** amostragem ajustada por tarefa (src/lib/parametros.ts); sem isso valem os padrões de sempre */ temperature?: number; top_p?: number };

export function llmConfig(): Cfg {
  return {
    base: process.env.MAXIMUS_LLM_BASE_URL || "https://ai-gateway.vercel.sh/v1",
    model: process.env.MAXIMUS_MODEL || "anthropic/claude-sonnet-4.5",
  };
}

/** POST ao provedor; se ele recusar o pedido de raciocínio extra (400), tenta de novo sem ele. */
async function postar(cfg: Cfg, key: string, corpo: Record<string, unknown>, signal: AbortSignal): Promise<Response> {
  // Orçamento do servidor (§59): só chamadas feitas com chave guardada no ambiente gastam e são limitadas; chave do usuário passa direto.
  const prov = provedorDaBase(cfg.base);
  if (prov && ehChaveDoServidor(key) && !tentar(prov).ok) throw new ErroProvedor(429);
  const envia = (extra?: Record<string, unknown>) =>
    fetch(`${cfg.base}/chat/completions`, { method: "POST", signal, redirect: "error", headers: { "Content-Type": "application/json", ...(key === SEM_CHAVE ? {} : { Authorization: `Bearer ${key}` }) }, body: JSON.stringify({ ...extra, ...corpo }) });
  const r = await envia(cfg.extra);
  if (r.status === 400 && cfg.extra && Object.keys(cfg.extra).length) {
    await r.body?.cancel().catch(() => {});
    return envia();
  }
  return r;
}

type Msg = { role: "system" | "user" | "assistant"; content: string };

/** Linhas SSE -> pedaços. Ignora o que não for JSON válido. O corpo inteiro tem teto de bytes. */
export async function* lerSse(corpo: ReadableStream<Uint8Array>, maxBytes = 200_000): AsyncGenerator<Pedaco> {
  const reader = corpo.getReader();
  const dec = new TextDecoder();
  const sep = separadorPensamento();
  let resto = "";
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) throw new Error("resposta grande demais");
      resto += dec.decode(value, { stream: true });
      let i: number;
      while ((i = resto.indexOf("\n")) >= 0) {
        const linha = resto.slice(0, i).trim();
        resto = resto.slice(i + 1);
        if (!linha.startsWith("data:")) continue;
        const dado = linha.slice(5).trim();
        if (dado === "[DONE]") {
          yield* sep.fim();
          return;
        }
        let j: { choices?: { delta?: { content?: unknown; reasoning_content?: unknown; reasoning?: unknown } }[] };
        try {
          j = JSON.parse(dado);
        } catch {
          continue;
        }
        const d = j.choices?.[0]?.delta;
        if (!d) continue;
        const r = typeof d.reasoning_content === "string" ? d.reasoning_content : typeof d.reasoning === "string" ? d.reasoning : "";
        if (r) yield { k: "r", s: r };
        if (typeof d.content === "string" && d.content) yield* sep.push(d.content);
      }
    }
    yield* sep.fim();
  } finally {
    reader.releaseLock?.();
  }
}

export async function* conversarEmFluxo(key: string, messages: Msg[], signal: AbortSignal, maxTokens: number, cfg: Cfg = llmConfig()): AsyncGenerator<Pedaco> {
  if (cfg.semFluxo || /^https:\/\/[^/]+\.trycloudflare\.com\//.test(cfg.base)) {
    // sem SSE: uma chamada comum; o texto sai como um único pedaço (o raciocínio, se vier separado, é descartado)
    const t = await conversarUmaVez(key, messages, signal, maxTokens, 12000, cfg);
    if (t) yield { k: "d", s: t };
    return;
  }
  const res = await postar(cfg, key, { model: cfg.model, max_tokens: maxTokens, temperature: cfg.temperature ?? 0.6, ...(cfg.top_p !== undefined ? { top_p: cfg.top_p } : {}), stream: true, messages }, signal);
  if (!res.ok || !res.body) throw new ErroProvedor(res.status);
  yield* lerSse(res.body);
}

/** Chamada comum (sem fluxo) ao modelo. Devolve o texto, cortado em `max` caracteres. */
export async function conversarUmaVez(key: string, messages: Msg[], signal: AbortSignal, maxTokens: number, max = 6000, cfg: Cfg = llmConfig()): Promise<string> {
  const res = await postar(cfg, key, { model: cfg.model, max_tokens: maxTokens, temperature: cfg.temperature ?? 0.4, ...(cfg.top_p !== undefined ? { top_p: cfg.top_p } : {}), messages }, signal);
  if (!res.ok) throw new ErroProvedor(res.status);
  const data = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
  const t = data.choices?.[0]?.message?.content;
  return typeof t === "string" ? semPensamento(t).slice(0, max) : "";
}
