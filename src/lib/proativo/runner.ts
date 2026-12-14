import { lerGmail, lerAgenda } from "../googleDados";
import { googleConectado } from "../google";
import type { Fontes } from "../digest";
import type { State } from "../store";
import { cabecalhosIA } from "../conselho";
import { alertasDe, devidasAgora } from "./ciclo";
import type { Contexto } from "./executar";

/** Fontes reais do navegador: Google (se conectado e válido) e manchetes. Fonte indisponível fica de fora e o digest avisa. */
export async function fontesDoNavegador(): Promise<Fontes> {
  const f: Fontes = {};
  if (googleConectado()) {
    try { f.eventos = await lerAgenda(); } catch { /* sessão expirada: fica sem */ }
    try { f.emails = await lerGmail(); } catch { /* idem */ }
  }
  try {
    const r = await fetch("/api/noticias?fonte=todas", { headers: { Accept: "application/json" } });
    if (r.ok) { const j = (await r.json()) as { manchetes?: Fontes["noticias"] }; if (Array.isArray(j.manchetes)) f.noticias = j.manchetes.slice(0, 20); }
  } catch { /* sem rede */ }
  return f;
}

/** Roda um pedido no agente (servidor) e devolve o texto final. Sem IA configurada, lança com o aviso do servidor. */
export async function chamarAgente(pedido: string, agente = "max"): Promise<string> {
  const res = await fetch("/api/agente", { method: "POST", headers: { "Content-Type": "application/json", ...cabecalhosIA() }, body: JSON.stringify({ pedido: pedido.slice(0, 4000), agente }), credentials: "same-origin" });
  if (!res.ok || !res.body) { const j = (await res.json().catch(() => ({}))) as { error?: unknown }; throw new Error(typeof j.error === "string" ? j.error : "Não consegui falar com o agente."); }
  const texto = await res.text();
  let fim = "";
  for (const l of texto.split("\n")) { try { const e = JSON.parse(l) as { t?: string; texto?: string; erro?: string }; if (e.t === "fim" && e.texto) fim = e.texto; else if (e.t === "erro") throw new Error(e.erro ?? "erro do agente"); } catch (x) { if (x instanceof Error && x.message !== "Unexpected end of JSON input" && !/JSON/.test(x.message)) throw x; } }
  if (!fim) throw new Error("O agente terminou sem resposta.");
  return fim;
}

export function contextoDoApp(state: State, projeto?: { nome: string; notas: string[] }): Contexto {
  return { agora: new Date(), state, fontes: fontesDoNavegador, agente: chamarAgente, projeto };
}
export { alertasDe, devidasAgora };
