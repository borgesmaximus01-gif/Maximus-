import type { Profile } from "./security";
import { cabecalhosIA, soIaAberta, temIA } from "./conselho";
import { lerLocal } from "./llmlocal";
import { lerMotor } from "./motores/motores";

export type Troca = { de: string; para: string; motivo: string };
export type RespostaChat = { text: string; source: "llm" | "local"; flag?: string; aviso?: string; /** provedor · modelo que de fato responderam */ modelos?: string[]; /** como a pergunta foi classificada */ tarefa?: string; trocas?: Troca[]; profilePatch?: Partial<Profile> };
export type Ouvintes = {
  /** rascunho ou revisão começou */
  etapa?: (n: "rascunho" | "revisao" | "conselho" | "debate" | "sintese") => void;
  /** conselho de IAs: um modelo terminou a sua resposta */
  voz?: (nome: string, texto: string) => void;
  /** raciocínio enviado pelo provedor (pode nunca vir) */
  raciocinio?: (s: string) => void;
  /** texto do rascunho */
  rascunho?: (s: string) => void;
  /** texto da resposta final, aos poucos */
  resposta?: (s: string) => void;
  /** fallback: uma voz caiu e outra assumiu */
  troca?: (t: Troca) => void;
  /** só no modelo do navegador: baixando/carregando o modelo (0..1) */
  carregando?: (frac: number, texto: string) => void;
};

/**
 * Lê /api/chat/stream (NDJSON). Devolve o evento "fim". Lança erro se a conexão falhar ou o fluxo acabar sem "fim";
 * quem chama usa então o cérebro local, no navegador.
 */
export async function conversarEmFluxo(payload: unknown, on: Ouvintes, signal?: AbortSignal, cabecalhos?: Record<string, string>): Promise<RespostaChat> {
  // Sem chave de provedor, mas com o modelo do navegador ligado: a conversa nem sai do aparelho.
  const motores = !cabecalhos && soIaAberta() ? lerMotor() : null;
  if (motores) {
    const { conversarNoMotorLocal } = await import("./chatmotor");
    return conversarNoMotorLocal(payload, motores, on, signal);
  }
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
        if (e.n === "rascunho" || e.n === "revisao" || e.n === "conselho" || e.n === "debate" || e.n === "sintese") on.etapa?.(e.n);
        break;
      case "v":
        if (typeof e.n === "string" && typeof e.s === "string") on.voz?.(e.n.slice(0, 40), e.s.slice(0, 1500));
        break;
      case "fb":
        if (typeof e.de === "string" && typeof e.para === "string") on.troca?.({ de: e.de.slice(0, 100), para: e.para.slice(0, 100), motivo: typeof e.motivo === "string" ? e.motivo.slice(0, 60) : "" });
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
          fim = { text: e.text.slice(0, 4000), source: e.source, ...(typeof e.flag === "string" ? { flag: e.flag } : {}), ...(typeof e.aviso === "string" ? { aviso: e.aviso.slice(0, 200) } : {}), ...(Array.isArray(e.modelos) ? { modelos: e.modelos.filter((x): x is string => typeof x === "string").slice(0, 12).map((x) => x.slice(0, 100)) } : {}), ...(typeof e.tarefa === "string" ? { tarefa: e.tarefa.slice(0, 40) } : {}), ...(Array.isArray(e.trocas) ? { trocas: (e.trocas as Troca[]).filter((t) => t && typeof t.de === "string" && typeof t.para === "string").slice(0, 8).map((t) => ({ de: t.de.slice(0, 100), para: t.para.slice(0, 100), motivo: String(t.motivo ?? "").slice(0, 60) })) } : {}), ...(e.profilePatch && typeof e.profilePatch === "object" ? { profilePatch: e.profilePatch as Partial<Profile> } : {}) };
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
