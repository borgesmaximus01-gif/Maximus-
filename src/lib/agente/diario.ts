/**
 * Diário de decisões do agente: cada execução (pedido, método, ferramentas chamadas, resultado, hora) fica registrada
 * no navegador, pesquisável e exportável em Markdown, para que as decisões e ações do Max sejam rastreáveis.
 * Guarda só o necessário (textos cortados), no máximo 200 entradas. Nada sai do aparelho.
 */
export type Passo = { ferramenta: string; args: Record<string, unknown>; ok?: boolean; resultado?: string; pensamento?: string };
export type Entrada = { id: string; quando: string; pedido: string; skill?: string; passos: Passo[]; resposta: string; parou?: string; erro?: string };

const CHAVE = "maximus.agente.diario.v1";
export const MAX_ENTRADAS = 200;
type Armazem = Pick<Storage, "getItem" | "setItem">;
const cortar = (s: unknown, n: number) => String(s ?? "").slice(0, n);

function argsCurtos(a: unknown): Record<string, unknown> {
  const t = JSON.stringify(a && typeof a === "object" ? a : {});
  return t.length <= 600 ? (JSON.parse(t) as Record<string, unknown>) : { cortado: t.slice(0, 600) };
}

export function normalizar(x: unknown): Entrada | null {
  if (!x || typeof x !== "object") return null;
  const e = x as Record<string, unknown>;
  if (typeof e.id !== "string" || typeof e.quando !== "string" || typeof e.pedido !== "string") return null;
  const passos = Array.isArray(e.passos)
    ? e.passos.slice(0, 12).flatMap((p) => {
        if (!p || typeof p !== "object" || typeof (p as Passo).ferramenta !== "string") return [];
        const q = p as Passo;
        return [{ ferramenta: cortar(q.ferramenta, 40), args: argsCurtos(q.args), ok: q.ok === true ? true : q.ok === false ? false : undefined, resultado: q.resultado ? cortar(q.resultado, 400) : undefined, pensamento: q.pensamento ? cortar(q.pensamento, 300) : undefined }];
      })
    : [];
  return { id: cortar(e.id, 40), quando: cortar(e.quando, 40), pedido: cortar(e.pedido, 600), skill: typeof e.skill === "string" ? cortar(e.skill, 40) : undefined, passos, resposta: cortar(e.resposta, 3000), parou: typeof e.parou === "string" ? cortar(e.parou, 20) : undefined, erro: typeof e.erro === "string" ? cortar(e.erro, 300) : undefined };
}

export function lerDiario(a: Armazem | undefined = typeof localStorage === "undefined" ? undefined : localStorage): Entrada[] {
  if (!a) return [];
  try {
    const j = JSON.parse(a.getItem(CHAVE) ?? "[]");
    return Array.isArray(j) ? j.map(normalizar).filter((x): x is Entrada => !!x).slice(0, MAX_ENTRADAS) : [];
  } catch {
    return [];
  }
}

/** Entrada mais nova primeiro. Devolve a lista salva. */
export function registrar(e: Entrada, a: Armazem | undefined = typeof localStorage === "undefined" ? undefined : localStorage): Entrada[] {
  const n = normalizar(e);
  if (!a || !n) return [];
  const lista = [n, ...lerDiario(a).filter((x) => x.id !== n.id)].slice(0, MAX_ENTRADAS);
  try {
    a.setItem(CHAVE, JSON.stringify(lista));
  } catch {
    /* sem espaço: segue sem guardar */
  }
  return lista;
}

export const limparDiario = (a: Pick<Storage, "removeItem"> | undefined = typeof localStorage === "undefined" ? undefined : localStorage) => a?.removeItem(CHAVE);

export function exportarMarkdown(lista: Entrada[]): string {
  if (!lista.length) return "# Diário do agente\n\n(vazio)\n";
  return (
    "# Diário do agente\n\n" +
    lista
      .map((e) => {
        const passos = e.passos.map((p, i) => `${i + 1}. \`${p.ferramenta}\` ${p.ok === false ? "(falhou)" : ""}${p.pensamento ? `, motivo: ${p.pensamento}` : ""}\n   - argumentos: \`${JSON.stringify(p.args)}\`${p.resultado ? `\n   - resultado: ${p.resultado.replace(/\n+/g, " ").slice(0, 200)}` : ""}`).join("\n");
        return `## ${e.quando}\n\n**Pedido:** ${e.pedido}\n\n${e.skill ? `**Método:** ${e.skill}\n\n` : ""}${passos ? `**Decisões e ações:**\n${passos}\n\n` : "**Sem ferramentas usadas.**\n\n"}${e.erro ? `**Erro:** ${e.erro}\n` : `**Resposta:** ${e.resposta.slice(0, 600)}${e.parou ? `\n\n_Parou por: ${e.parou}._` : ""}\n`}`;
      })
      .join("\n---\n\n")
  );
}
