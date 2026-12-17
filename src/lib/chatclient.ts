import type { Profile } from "./security";
import { cabecalhosIA, temIA } from "./conselho";
import { lerLocal } from "./llmlocal";
import { gravarEvento } from "./nucleo/metricas";

export type RespostaChat = { text: string; source: "llm" | "local"; flag?: string; aviso?: string; profilePatch?: Partial<Profile>; /** notas por agente que participou (memória isolada) */ notas?: { agente: string; texto: string }[]; max?: { complexidade: string; chamadas: number; estrategia: string; agentes: string[] } };
export type Ouvintes = {
  /** rascunho ou revisão começou */
  etapa?: (n: "rascunho" | "revisao" | "conselho" | "debate" | "sintese" | "plano" | "delegacao" | "auditoria" | "verificacao") => void;
  /** o Max entendeu o pedido e traçou o plano (intenção → agentes) */
  plano?: (s: string) => void;
  /** conselho de IAs: um modelo terminou a sua resposta */
  voz?: (nome: string, texto: string) => void;
  /** raciocínio enviado pelo provedor (pode nunca vir) */
  raciocinio?: (s: string) => void;
  /** texto do rascunho */
  rascunho?: (s: string) => void;
  /** texto da resposta final, aos poucos */
  resposta?: (s: string) => void;
  /** só no modelo do navegador: baixando/carregando o modelo (0..1) */
  carregando?: (frac: number, texto: string) => void;
};

/**
 * Lê /api/chat/stream (NDJSON). Devolve o evento "fim". Lança erro se a conexão falhar ou o fluxo acabar sem "fim";
 * quem chama usa então o cérebro local, no navegador.
 */
export async function conversarEmFluxo(payload: unknown, on: Ouvintes, signal?: AbortSignal, cabecalhos?: Record<string, string>): Promise<RespostaChat> {
  // Motor local pareado: tenta primeiro. Se não der, segue pelo caminho normal e AVISA por que caiu.
  let avisoMotor = "";
  if (!cabecalhos) {
    const { tentarMotor } = await import("./chatmotor");
    const t = await tentarMotor(payload, on, signal);
    if (t && "resposta" in t) return t.resposta;
    if (t) avisoMotor = `Motor local indisponível (${t.motivo}). Usei o caminho normal.`;
  }
  const r = await conversarSemMotor(payload, on, signal, cabecalhos);
  return avisoMotor && !r.aviso ? { ...r, aviso: avisoMotor } : avisoMotor ? { ...r, aviso: `${avisoMotor} ${r.aviso}` } : r;
}

async function conversarSemMotor(payload: unknown, on: Ouvintes, signal?: AbortSignal, cabecalhos?: Record<string, string>): Promise<RespostaChat> {
  // Sem chave de provedor, mas com o modelo do navegador ligado: a conversa nem sai do aparelho.
  const noNavegador = !cabecalhos && !temIA() ? lerLocal() : null;
  if (noNavegador) {
    const { conversarNoNavegador } = await import("./chatlocal");
    return conversarNoNavegador(payload, noNavegador, on, signal);
  }
  const res = await fetch("/api/chat/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(cabecalhos ?? cabecalhosIA()) },
    body: JSON.stringify(payload),
    credentials: "same-origin",
    signal,
  });
  if (!res.ok || !res.body) throw new Error("erro");
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let resto = "";
  let fim: RespostaChat | null = null;
  let bytes = 0;
  const trata = (linha: string) => {
    if (!linha.trim()) return;
    let e: Record<string, unknown>;
    try {
      e = JSON.parse(linha);
    } catch {
      return;
    }
    switch (e.t) {
      case "e":
        if (e.n === "rascunho" || e.n === "revisao" || e.n === "conselho" || e.n === "debate" || e.n === "sintese" || e.n === "plano" || e.n === "delegacao" || e.n === "auditoria" || e.n === "verificacao") on.etapa?.(e.n);
        break;
      case "p":
        if (typeof e.s === "string") on.plano?.(e.s.slice(0, 300));
        break;
      case "m":
        // métrica de uma inferência REAL feita pelo servidor: alimenta o roteador (latência, disponibilidade, erros)
        if (typeof e.k === "string" && e.k.length <= 160 && typeof e.ok === "boolean" && typeof e.ms === "number" && Number.isFinite(e.ms)) gravarEvento({ k: e.k, ok: e.ok, ms: Math.max(0, Math.min(e.ms, 600_000)), ...(typeof e.status === "number" ? { status: e.status } : {}), ...(e.vazio === true ? { vazio: true } : {}) });
        break;
      case "v":
        if (typeof e.n === "string" && typeof e.s === "string") on.voz?.(e.n.slice(0, 40), e.s.slice(0, 1500));
        break;
      case "r":
        if (typeof e.s === "string") on.raciocinio?.(e.s);
        break;
      case "d":
        if (typeof e.s === "string") on.rascunho?.(e.s);
        break;
      case "a":
        if (typeof e.s === "string") on.resposta?.(e.s);
        break;
      case "fim":
        if (typeof e.text === "string" && (e.source === "llm" || e.source === "local")) {
          fim = { text: e.text.slice(0, 4000), source: e.source, ...(typeof e.flag === "string" ? { flag: e.flag } : {}), ...(typeof e.aviso === "string" ? { aviso: e.aviso.slice(0, 200) } : {}), ...(e.profilePatch && typeof e.profilePatch === "object" ? { profilePatch: e.profilePatch as Partial<Profile> } : {}), ...(Array.isArray(e.notas) ? { notas: e.notas.filter((n): n is { agente: string; texto: string } => !!n && typeof (n as { agente?: unknown }).agente === "string" && typeof (n as { texto?: unknown }).texto === "string").slice(0, 8) } : {}) };
        }
        break;
    }
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > 300_000) {
      await reader.cancel();
      throw new Error("fluxo grande demais");
    }
    resto += dec.decode(value, { stream: true });
    let i: number;
    while ((i = resto.indexOf("\n")) >= 0) {
      trata(resto.slice(0, i));
      resto = resto.slice(i + 1);
    }
  }
  trata(resto);
  if (!fim) throw new Error("fluxo sem fim");
  return fim;
}
