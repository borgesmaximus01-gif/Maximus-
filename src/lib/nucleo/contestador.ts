import { cabecalhosIA } from "../conselho";

/**
 * Contestador: em vez de concordar, o Max procura furos, premissas fracas, riscos e a melhor objeção ao que o dono afirma.
 * Chama o modelo de verdade (conselho ou modelo único); sem IA configurada, diz isso em vez de fingir uma contestação.
 */
export const INSTRUCAO = [
  "Você é o Contestador do dono. Não concorde por cortesia.",
  "Responda em português, em quatro partes curtas:",
  "1) Premissas escondidas ou fracas. 2) A melhor objeção, no argumento mais forte contra. 3) O que pode dar errado e quão provável é. 4) O que eu verificaria antes de decidir.",
  "Separe o que é fato do que é hipótese. Se faltar informação para contestar bem, diga o que falta. Não invente dados, números ou fontes.",
].join(" ");

export type ResultadoContestacao = { ok: true; texto: string; modelos: string[] } | { ok: false; motivo: string };

export function pedidoDeContestacao(afirmacao: string, contexto = ""): string {
  const a = afirmacao.trim().slice(0, 900);
  const c = contexto.trim().slice(0, 600);
  return `${INSTRUCAO}\n\nAFIRMAÇÃO OU PLANO:\n${a}${c ? `\n\nCONTEXTO:\n${c}` : ""}`;
}

export async function contestar(afirmacao: string, contexto = "", f: typeof fetch = fetch, cab: Record<string, string> = cabecalhosIA()): Promise<ResultadoContestacao> {
  if (afirmacao.trim().length < 12) return { ok: false, motivo: "Escreva a afirmação ou o plano com um pouco mais de detalhe." };
  try {
    const r = await f("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...cab },
      credentials: "same-origin",
      body: JSON.stringify({ mode: "mente", messages: [{ role: "user", content: pedidoDeContestacao(afirmacao, contexto) }] }),
    });
    const j = (await r.json()) as { text?: unknown; source?: unknown; modelos?: unknown };
    if (!r.ok) return { ok: false, motivo: "O servidor recusou o pedido. Tente de novo em instantes." };
    if (j.source !== "llm" || typeof j.text !== "string" || !j.text.trim()) return { ok: false, motivo: "Nenhum modelo de IA respondeu (sem chave configurada ou limite grátis esgotado). Em Conexões → Conselho de IAs você liga os modelos; não vou inventar uma contestação." };
    return { ok: true, texto: j.text, modelos: Array.isArray(j.modelos) ? j.modelos.filter((x): x is string => typeof x === "string").slice(0, 8) : [] };
  } catch {
    return { ok: false, motivo: "Sem rede ou o servidor não respondeu." };
  }
}
