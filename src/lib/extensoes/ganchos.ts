import { z } from "../zod";

/**
 * Ganchos (hooks) antes e depois de uma ferramenta. SÓ O DONO configura: o armazenamento é o do navegador dele e nenhum caminho do
 * modelo ou de conteúdo externo escreve aqui. Um gancho pode bloquear, exigir confirmação ou só registrar. Na dúvida vale o mais
 * restritivo (bloquear > confirmar > liberar), e um gancho ilegível é ignorado em silêncio NUNCA: vira recusa por segurança.
 */
export const Gancho = z
  .object({
    id: z.string().regex(/^[a-z0-9_-]{1,40}$/),
    quando: z.enum(["antes", "depois"]),
    /** nome exato da ferramenta, "*" para todas, ou prefixo terminado em "*" (ex.: "web_*") */
    ferramenta: z.string().regex(/^(\*|[a-z0-9_]{1,40}\*?)$/),
    acao: z.enum(["bloquear", "confirmar", "registrar"]),
    motivo: z.string().min(1).max(200),
    /** só vale se o argumento `campo` (texto) contiver `contem` (sem diferenciar maiúsculas) */
    condicao: z.object({ campo: z.string().regex(/^[a-zA-Z0-9_]{1,40}$/), contem: z.string().min(1).max(100) }).strict().optional(),
  })
  .strict();
export type Gancho = z.infer<typeof Gancho>;
export const Ganchos = z.array(Gancho).max(50);

export type Evento = { ferramenta: string; args: Record<string, unknown>; resultado?: string };
export type Decisao = { decisao: "liberar" | "confirmar" | "bloquear"; motivos: string[]; registros: string[] };

const casa = (padrao: string, nome: string) => (padrao === "*" ? true : padrao.endsWith("*") ? nome.startsWith(padrao.slice(0, -1)) : padrao === nome);
const condicaoOk = (g: Gancho, e: Evento) => {
  if (!g.condicao) return true;
  const v = e.args[g.condicao.campo];
  return typeof v === "string" && v.toLowerCase().includes(g.condicao.contem.toLowerCase());
};

export function avaliar(ganchos: Gancho[], quando: "antes" | "depois", e: Evento): Decisao {
  const d: Decisao = { decisao: "liberar", motivos: [], registros: [] };
  for (const g of ganchos) {
    if (g.quando !== quando || !casa(g.ferramenta, e.ferramenta) || !condicaoOk(g, e)) continue;
    if (g.acao === "bloquear") (d.decisao = "bloquear"), d.motivos.push(g.motivo);
    else if (g.acao === "confirmar") {
      if (d.decisao === "liberar") d.decisao = "confirmar";
      d.motivos.push(g.motivo);
    } else d.registros.push(`${g.id}: ${e.ferramenta} (${g.motivo})`);
  }
  return d;
}

const CHAVE = "maximus.ganchos.v1";
/** Lê os ganchos do dono. Se o armazenamento estiver corrompido, devolve `null` (quem chama deve tratar como "bloquear tudo que mude algo"). */
export function lerGanchos(): Gancho[] | null {
  if (typeof localStorage === "undefined") return [];
  const bruto = localStorage.getItem(CHAVE);
  if (bruto === null) return [];
  try {
    const p = Ganchos.safeParse(JSON.parse(bruto));
    return p.success ? p.data : null;
  } catch {
    return null;
  }
}
export function salvarGanchos(g: Gancho[]): boolean {
  const p = Ganchos.safeParse(g);
  if (!p.success) return false;
  localStorage.setItem(CHAVE, JSON.stringify(p.data));
  return true;
}
