import { extrairResposta } from "../bateria";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9.,/-]+/g, " ").trim();

/**
 * Autoconsistência: vários rascunhos independentes, vence a resposta mais repetida (empate: a primeira).
 * Devolve o TEXTO do primeiro rascunho que deu a resposta vencedora, para a conferência ler a linha RESPOSTA dele.
 */
export function votoMajoritario(rascunhos: string[]): string {
  if (!rascunhos.length) return "";
  const cont = new Map<string, { n: number; texto: string }>();
  for (const t of rascunhos) {
    const k = norm(extrairResposta(t));
    const e = cont.get(k);
    if (e) e.n++;
    else cont.set(k, { n: 1, texto: t });
  }
  let melhor: { n: number; texto: string } | undefined;
  for (const e of cont.values()) if (!melhor || e.n > melhor.n) melhor = e;
  return melhor!.texto;
}

export const ESTRATEGIAS = ["direto", "voto3", "revisado"] as const;
export type Estrategia = (typeof ESTRATEGIAS)[number];
