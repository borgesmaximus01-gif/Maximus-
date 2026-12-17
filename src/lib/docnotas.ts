import { z } from "./zod";

/** Anotações e marcadores por documento (ficam só neste navegador). Citam a página/capítulo quando o documento tem marcadores. */
const Nota = z.object({ id: z.string().regex(/^[a-z0-9]{6,16}$/), t: z.string().min(1).max(600), tipo: z.enum(["nota", "marcador"]), ref: z.string().max(30).optional(), em: z.number().int().nonnegative() }).strict();
export type NotaDoc = z.infer<typeof Nota>;
const Mapa = z.record(z.string().max(60), z.array(Nota).max(200));
export type Armazem = Pick<Storage, "getItem" | "setItem">;
const CHAVE = "maximus.docnotas.v1";
const novoId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join("");

function ler(a: Armazem): z.infer<typeof Mapa> {
  try {
    const p = Mapa.safeParse(JSON.parse(a.getItem(CHAVE) ?? "{}"));
    return p.success ? p.data : {};
  } catch {
    return {};
  }
}
export const notasDe = (a: Armazem, docId: string): NotaDoc[] => ler(a)[docId] ?? [];
export function adicionarNota(a: Armazem, docId: string, n: { t: string; tipo: "nota" | "marcador"; ref?: string }, agora = Date.now()): boolean {
  const t = n.t.replace(/\s+/g, " ").trim().slice(0, 600);
  if (!t || !docId) return false;
  const m = ler(a);
  const l = (m[docId] ?? []).filter((x) => !(x.tipo === n.tipo && x.t === t));
  l.push({ id: novoId(), t, tipo: n.tipo, ...(n.ref ? { ref: n.ref.slice(0, 30) } : {}), em: agora });
  m[docId] = l.slice(-200);
  a.setItem(CHAVE, JSON.stringify(m));
  return true;
}
export function removerNota(a: Armazem, docId: string, id: string) {
  const m = ler(a);
  m[docId] = (m[docId] ?? []).filter((x) => x.id !== id);
  if (!m[docId].length) delete m[docId];
  a.setItem(CHAVE, JSON.stringify(m));
}
/** Apagar o documento apaga as anotações dele. */
export function apagarNotasDe(a: Armazem, docId: string) {
  const m = ler(a);
  delete m[docId];
  a.setItem(CHAVE, JSON.stringify(m));
}
