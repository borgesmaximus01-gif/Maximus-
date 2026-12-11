import { cabecalhosIA, temIA } from "../conselho";
import type { Tarefa } from "./ia";

export type RespostaIA = { ok: true; texto: string } | { ok: false; erro: string };

/** Há um modelo do usuário configurado (conselho ou cérebro único). Sem ele a Fábrica usa os modelos prontos. */
export const iaDisponivel = () => temIA();

/** Pede um texto à IA. Nunca lança: devolve a mensagem de erro para mostrar na tela. */
export async function pedirIA(tarefa: Tarefa, dados: Record<string, string>, signal?: AbortSignal): Promise<RespostaIA> {
  try {
    const r = await fetch("/api/fabrica", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...cabecalhosIA() },
      body: JSON.stringify({ tarefa, dados }),
      credentials: "same-origin",
      signal,
    });
    const j = (await r.json().catch(() => ({}))) as { texto?: unknown; error?: unknown };
    if (r.ok && typeof j.texto === "string" && j.texto.trim()) return { ok: true, texto: j.texto };
    return { ok: false, erro: typeof j.error === "string" ? j.error : "A IA não respondeu." };
  } catch (e) {
    return { ok: false, erro: (e as Error)?.name === "AbortError" ? "Cancelado." : "Sem conexão com o servidor." };
  }
}
