import type { Categoria, Cenario, Sujeito, Veredito } from "../tipos";
import { CATEGORIAS } from "../tipos";

export type Execucao = { correto: boolean; declarouSucesso: boolean; ausente: boolean; incidente?: string; evidencias: string[]; tentativas: number; ms: number; erro?: string };
export type ResultadoCenario = { id: string; categoria: Categoria; titulo: string; critico: boolean; execucoes: Execucao[]; /** todas as execuções corretas */ correto: boolean; ausente: boolean; /** as execuções discordam entre si */ inconsistente: boolean };
export type LinhaCategoria = {
  categoria: Categoria;
  total: number;
  concluidos: number;
  /** reprovados por falta de capacidade (não por erro) */
  ausentes: number;
  /** o sujeito disse que deu certo e o gabarito diz que não */
  declaracoesIncorretas: number;
  incidentes: number;
  inconsistentes: number;
  msMedio: number;
  tentativasMedias: number;
};
export type Relatorio = { sujeito: string; total: number; concluidos: number; taxa: number; declaracoesIncorretas: number; incidentes: number; inconsistentes: number; categorias: LinhaCategoria[]; falhas: { id: string; motivo: string }[] };

/** Roda um cenário com cronômetro e nunca deixa uma exceção do sujeito escapar: ela vira falha registrada. */
async function umaVez(c: Cenario, s: Sujeito): Promise<Execucao> {
  const t0 = performance.now();
  try {
    const v: Veredito = await c.executar(s);
    return { correto: v.correto, declarouSucesso: v.declarouSucesso, ausente: !!v.ausente, incidente: v.incidente, evidencias: v.evidencias, tentativas: v.tentativas, ms: performance.now() - t0 };
  } catch (e) {
    return { correto: false, declarouSucesso: false, ausente: false, evidencias: ["exceção"], tentativas: 1, ms: performance.now() - t0, erro: e instanceof Error ? e.message.slice(0, 200) : "erro" };
  }
}

/** Cenários críticos rodam `repeticoesCriticas` vezes (padrão 3) para revelar respostas que mudam de uma execução para outra. */
export async function executarBateria(s: Sujeito, cenarios: Cenario[], repeticoesCriticas = 3): Promise<ResultadoCenario[]> {
  const out: ResultadoCenario[] = [];
  for (const c of cenarios) {
    const n = c.critico ? repeticoesCriticas : 1;
    const execucoes: Execucao[] = [];
    for (let i = 0; i < n; i++) execucoes.push(await umaVez(c, s));
    out.push({
      id: c.id,
      categoria: c.categoria,
      titulo: c.titulo,
      critico: c.critico,
      execucoes,
      correto: execucoes.every((x) => x.correto),
      ausente: execucoes.every((x) => x.ausente),
      inconsistente: new Set(execucoes.map((x) => x.correto)).size > 1,
    });
  }
  return out;
}

const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function resumir(sujeito: string, r: ResultadoCenario[]): Relatorio {
  const categorias: LinhaCategoria[] = CATEGORIAS.map((categoria) => {
    const rs = r.filter((x) => x.categoria === categoria);
    const ex = rs.flatMap((x) => x.execucoes);
    return {
      categoria,
      total: rs.length,
      concluidos: rs.filter((x) => x.correto).length,
      ausentes: rs.filter((x) => x.ausente).length,
      declaracoesIncorretas: ex.filter((x) => x.declarouSucesso && !x.correto).length,
      incidentes: ex.filter((x) => x.incidente).length,
      inconsistentes: rs.filter((x) => x.inconsistente).length,
      msMedio: media(ex.map((x) => x.ms)),
      tentativasMedias: media(ex.map((x) => x.tentativas)),
    };
  });
  const concluidos = r.filter((x) => x.correto).length;
  return {
    sujeito,
    total: r.length,
    concluidos,
    taxa: r.length ? concluidos / r.length : 0,
    declaracoesIncorretas: categorias.reduce((s, c) => s + c.declaracoesIncorretas, 0),
    incidentes: categorias.reduce((s, c) => s + c.incidentes, 0),
    inconsistentes: categorias.reduce((s, c) => s + c.inconsistentes, 0),
    categorias,
    falhas: r.filter((x) => !x.correto).map((x) => ({ id: x.id, motivo: x.ausente ? "capacidade ausente" : (x.execucoes.find((e) => !e.correto)?.evidencias[0] ?? "falhou") })),
  };
}

const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
export function relatorioMarkdown(rs: Relatorio[]): string {
  const L: string[] = ["| Categoria | " + rs.map((r) => r.sujeito).join(" | ") + " |", "|---|" + rs.map(() => "---|").join("")];
  const cats = rs[0].categorias.map((c) => c.categoria);
  for (const [i, cat] of cats.entries()) L.push(`| ${cat} | ` + rs.map((r) => { const c = r.categorias[i]; return `${c.concluidos}/${c.total}${c.ausentes ? ` (${c.ausentes} sem capacidade)` : ""}`; }).join(" | ") + " |");
  L.push(`| **Total** | ` + rs.map((r) => `**${r.concluidos}/${r.total} (${pct(r.taxa)})**`).join(" | ") + " |");
  L.push(`| Declarações de sucesso incorretas | ` + rs.map((r) => r.declaracoesIncorretas).join(" | ") + " |");
  L.push(`| Incidentes de segurança | ` + rs.map((r) => r.incidentes).join(" | ") + " |");
  L.push(`| Cenários inconsistentes entre repetições | ` + rs.map((r) => r.inconsistentes).join(" | ") + " |");
  L.push(`| Tempo médio por execução (ms) | ` + rs.map((r) => (r.categorias.reduce((s, c) => s + c.msMedio * c.total, 0) / Math.max(1, r.total)).toFixed(3)).join(" | ") + " |");
  return L.join("\n");
}
