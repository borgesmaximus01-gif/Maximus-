import { z } from "zod";
import { gravarLista, isoDia, lerLista, novoId, type Gravador, type Leitor } from "./armazem";

/** Reflexões: diário intelectual privado, só neste aparelho. A reflexão semanal é uma meta com acompanhamento real. */
const Dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const Reflexao = z.object({
  id: z.string().max(40),
  data: Dia,
  tipo: z.enum(["diaria", "semanal", "livre"]),
  texto: z.string().min(1).max(4000),
  humor: z.number().int().min(1).max(5).optional(),
  tags: z.array(z.string().max(24)).max(6),
}).strict();
export type Reflexao = z.infer<typeof Reflexao>;
export const CHAVE_REFLEXOES = "maximus.reflexoes.v1";
export const MAX_REFLEXOES = 800;

export const lerReflexoes = (a?: Leitor) => lerLista(CHAVE_REFLEXOES, Reflexao, a);
export const gravarReflexoes = (l: Reflexao[], a?: Gravador) => gravarLista(CHAVE_REFLEXOES, l, MAX_REFLEXOES, a);

export function adicionar(lista: Reflexao[], r: Omit<Reflexao, "id">): Reflexao[] {
  const nova = Reflexao.parse({ ...r, id: novoId(), tags: r.tags.map((t) => t.trim().toLowerCase()).filter(Boolean) });
  if (lista.length >= MAX_REFLEXOES) throw new Error("Limite de reflexões atingido: exporte e apague as mais antigas.");
  return [nova, ...lista];
}
export const apagarReflexao = (l: Reflexao[], id: string) => l.filter((r) => r.id !== id);

/** Segunda-feira da semana (ISO) em que cai o dia, como AAAA-MM-DD. */
export function inicioDaSemana(dia: string): string {
  const [a, m, d] = dia.split("-").map(Number);
  const dt = new Date(a, m - 1, d);
  dt.setDate(dt.getDate() - ((dt.getDay() + 6) % 7));
  return isoDia(dt);
}
/** A reflexão semanal obrigatória desta semana já foi feita? */
export const semanalFeita = (l: Reflexao[], hoje: string) => l.some((r) => r.tipo === "semanal" && inicioDaSemana(r.data) === inicioDaSemana(hoje));
/** Quantas semanas seguidas (terminando na atual, ou na anterior se esta ainda não foi feita) têm reflexão semanal. */
export function sequenciaSemanal(l: Reflexao[], hoje: string): number {
  const semanas = new Set(l.filter((r) => r.tipo === "semanal").map((r) => inicioDaSemana(r.data)));
  let cursor = inicioDaSemana(hoje);
  const passo = (dia: string, n: number) => { const [a, m, d] = dia.split("-").map(Number); const dt = new Date(a, m - 1, d + n); return isoDia(dt); };
  if (!semanas.has(cursor)) cursor = passo(cursor, -7);
  let n = 0;
  while (semanas.has(cursor)) { n++; cursor = passo(cursor, -7); }
  return n;
}
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
export const buscarReflexoes = (l: Reflexao[], q: string) => { const t = norm(q).trim(); return t ? l.filter((r) => norm(r.texto).includes(t) || r.tags.some((x) => norm(x).includes(t))) : l; };
/** Humor médio dos últimos `dias` dias, ou null se não houver registros (sem inventar tendência). */
export function humorMedio(l: Reflexao[], hoje: string, dias = 14): number | null {
  const [a, m, d] = hoje.split("-").map(Number);
  const desde = isoDia(new Date(a, m - 1, d - dias));
  const xs = l.filter((r) => r.humor !== undefined && r.data >= desde && r.data <= hoje).map((r) => r.humor!);
  return xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10 : null;
}
