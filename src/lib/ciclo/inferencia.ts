import { PROVEDORES } from "../cerebroia";
import { semPensamentoTexto } from "./texto";
import type { Modelo } from "./roster";

export type Msg = { role: "system" | "user" | "assistant"; content: string };
export type Tentativa = Modelo & { motivo?: string };
export type Resposta = {
  ok: boolean;
  texto?: string;
  modelo?: { provedor: string; pedido: string; real: string };
  tentativas: Tentativa[];
  /** falhas que levaram à troca de modelo (fallback explícito) */
  fallback: { de: string; para: string; motivo: string }[];
  tokens?: { entrada?: number; saida?: number };
  ms?: number;
  /** a revisão usou modelo diferente do autor? (só faz sentido quando se pede `evitar`) */
  independente?: boolean;
  motivo?: string;
};
export type Inferir = (p: { cadeia: Modelo[]; messages: Msg[]; maxTokens: number; evitar?: string }) => Promise<Resposta>;

export const CHAVES_ENV: Record<Modelo["p"], string> = { openrouter: "OPENROUTER_API_KEY", nvidia: "NVIDIA_API_KEY", groq: "GROQ_API_KEY", gemini: "GEMINI_API_KEY" };
export const temChave = (env: Record<string, string | undefined>, p: Modelo["p"]) => /^[\x21-\x7e]{8,200}$/.test(env[CHAVES_ENV[p]] ?? "");
export const mesmoModelo = (a: string, b: string) => a.replace(/:free$/, "") === b.replace(/:free$/, "");

/** Inferência REAL: chama o provedor com a chave do ambiente. Nunca devolve texto inventado: sem chave ou sem resposta, falha. */
export function inferirReal(env: Record<string, string | undefined>, timeoutMs: number, buscar: typeof fetch = fetch): Inferir {
  return async ({ cadeia, messages, maxTokens, evitar }) => {
    const tentativas: Tentativa[] = [];
    const fallback: Resposta["fallback"] = [];
    let alvo = cadeia.filter((m) => temChave(env, m.p));
    let independente: boolean | undefined;
    if (evitar) {
      const outros = alvo.filter((m) => !mesmoModelo(m.m, evitar));
      independente = outros.length > 0;
      if (outros.length) alvo = outros;
    }
    if (!alvo.length) return { ok: false, tentativas, fallback, motivo: "nenhum provedor da cadeia tem chave configurada", independente };
    for (const [i, c] of alvo.entries()) {
      const t0 = Date.now();
      const falha = (motivo: string) => {
        tentativas.push({ ...c, motivo });
        const prox = alvo[i + 1];
        if (prox) fallback.push({ de: `${c.p}/${c.m}`, para: `${prox.p}/${prox.m}`, motivo });
      };
      try {
        const res = await buscar(`${PROVEDORES[c.p].base}/chat/completions`, {
          method: "POST",
          signal: AbortSignal.timeout(timeoutMs),
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${env[CHAVES_ENV[c.p]]}` },
          body: JSON.stringify({ model: c.m, max_tokens: maxTokens, temperature: 0.4, messages }),
        });
        if (!res.ok) {
          falha(`HTTP ${res.status}`);
          continue;
        }
        const d = (await res.json()) as { model?: string; choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
        const texto = semPensamentoTexto(d.choices?.[0]?.message?.content ?? "");
        if (!texto) {
          falha("resposta vazia");
          continue;
        }
        tentativas.push({ ...c });
        return { ok: true, texto: texto.slice(0, 6000), modelo: { provedor: c.p, pedido: c.m, real: String(d.model ?? c.m).slice(0, 120) }, tentativas, fallback, tokens: { entrada: d.usage?.prompt_tokens, saida: d.usage?.completion_tokens }, ms: Date.now() - t0, independente };
      } catch (e) {
        falha(e instanceof Error && e.name === "TimeoutError" ? "tempo esgotado" : "falha de rede");
      }
    }
    return { ok: false, tentativas, fallback, motivo: "todos os modelos da cadeia falharam", independente };
  };
}
