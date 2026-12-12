import { z } from "../zod";
import { falasDoPasso, linhaDoQuadro, type Passo } from "../aula";
import { validar, type Grafico } from "./grafico";

/**
 * Linha do tempo da lousa: a aula como uma lista de comandos VALIDADOS (narrar, quadro, fórmula, gráfico, modelo 3D, câmera), cada um com
 * o instante em que acontece. O estado da lousa em qualquer instante é RECONSTRUÍDO a partir dos comandos até aquele instante, então
 * avançar, voltar e pular nunca deixam voz, quadro e modelo fora de sincronia. Nada aqui executa código: o gráfico passa pelo mesmo
 * analisador seguro (sem eval) das aulas, e o modelo 3D é só um identificador que a sala já conhece.
 */
export const LIMITES = { eventos: 500, duracaoMs: 2 * 3600_000, texto: 1200, latex: 300 } as const;

const Texto = z.string().trim().min(1).max(LIMITES.texto);
const GraficoZ = z
  .object({
    curvas: z.array(z.object({ expr: z.string().min(1).max(120), rotulo: z.string().max(60).optional() }).strict()).min(1).max(4),
    x: z.tuple([z.number(), z.number()]),
    y: z.tuple([z.number(), z.number()]).optional(),
    titulo: z.string().max(80).optional(),
  })
  .strict();

export const Comando = z.discriminatedUnion("c", [
  z.object({ c: z.literal("narrar"), texto: Texto, /** duração estimada da fala, em ms */ ms: z.number().int().min(200).max(120_000) }).strict(),
  z.object({ c: z.literal("quadro"), texto: Texto }).strict(),
  z.object({ c: z.literal("formula"), latex: z.string().trim().min(1).max(LIMITES.latex) }).strict(),
  z.object({ c: z.literal("grafico"), grafico: GraficoZ }).strict(),
  z.object({ c: z.literal("modelo3d"), id: z.string().regex(/^[a-z0-9_-]{1,40}$/) }).strict(),
  z.object({ c: z.literal("camera"), vista: z.enum(["frente", "topo", "lado", "livre"]), zoom: z.number().min(0.5).max(3) }).strict(),
  z.object({ c: z.literal("limpar") }).strict(),
]);
export type Comando = z.infer<typeof Comando>;
export const Evento = z.object({ t: z.number().int().min(0).max(LIMITES.duracaoMs), cmd: Comando }).strict();
export type Evento = z.infer<typeof Evento>;
export const LinhaDoTempo = z.array(Evento).max(LIMITES.eventos);
export type LinhaDoTempo = Evento[];

/** Confere forma, ordem dos instantes e a validade de cada gráfico. Devolve a lista ou o motivo da recusa. */
export function validarLinha(x: unknown): { ok: true; linha: LinhaDoTempo } | { ok: false; erro: string } {
  const p = LinhaDoTempo.safeParse(x);
  if (!p.success) return { ok: false, erro: "formato inválido" };
  let ant = 0;
  for (const [i, e] of p.data.entries()) {
    if (e.t < ant) return { ok: false, erro: `evento ${i} fora de ordem` };
    ant = e.t;
    if (e.cmd.c === "grafico") {
      const motivo = validar(e.cmd.grafico as Grafico);
      if (motivo) return { ok: false, erro: `gráfico do evento ${i}: ${motivo}` };
    }
  }
  return { ok: true, linha: p.data };
}

export type EstadoLousa = {
  narracao: string;
  linhas: { texto: string; formula: boolean }[];
  grafico: Grafico | null;
  modelo3d: string | null;
  camera: { vista: "frente" | "topo" | "lado" | "livre"; zoom: number };
};
export const LOUSA_VAZIA: EstadoLousa = { narracao: "", linhas: [], grafico: null, modelo3d: null, camera: { vista: "frente", zoom: 1 } };

/** O estado da lousa no instante `t` (inclusive). Pura e determinística: `estadoEm(l, t)` não depende de nenhuma chamada anterior. */
export function estadoEm(linha: LinhaDoTempo, t: number): EstadoLousa {
  const s: EstadoLousa = { ...LOUSA_VAZIA, linhas: [], camera: { ...LOUSA_VAZIA.camera } };
  for (const e of linha) {
    if (e.t > t) break;
    const c = e.cmd;
    if (c.c === "narrar") s.narracao = c.texto;
    else if (c.c === "quadro") s.linhas.push({ texto: c.texto, formula: false });
    else if (c.c === "formula") s.linhas.push({ texto: c.latex, formula: true });
    else if (c.c === "grafico") s.grafico = c.grafico as Grafico;
    else if (c.c === "modelo3d") s.modelo3d = c.id;
    else if (c.c === "camera") s.camera = { vista: c.vista, zoom: c.zoom };
    else if (c.c === "limpar") (s.linhas = []), (s.grafico = null), (s.modelo3d = null), (s.narracao = "");
  }
  return s;
}

export const duracaoDe = (linha: LinhaDoTempo): number =>
  linha.reduce((m, e) => Math.max(m, e.t + (e.cmd.c === "narrar" ? e.cmd.ms : 0)), 0);

/** Estimativa de fala: ~15 caracteres por segundo, com piso. É estimativa; a duração real vem da voz que estiver falando. */
export const msDaFala = (texto: string): number => Math.min(120_000, Math.max(1500, Math.round((texto.length / 15) * 1000)));

/**
 * Converte um passo de aula na linha do tempo: cada fala é narrada em sequência e cada ponto do quadro entra quando a fração da
 * narração correspondente passou (a mesma regra que a sala usa); o gráfico entra depois de todos os pontos.
 */
export function linhaDoPasso(passo: Passo, modelo3d?: string): LinhaDoTempo {
  const out: LinhaDoTempo = [];
  const falas = falasDoPasso(passo);
  const duracoes = falas.map(msDaFala);
  const total = duracoes.reduce((a, b) => a + b, 0) || 1;
  const L = passo.quadro.length;
  if (modelo3d) out.push({ t: 0, cmd: { c: "modelo3d", id: modelo3d } });
  let t = 0;
  for (const [i, f] of falas.entries()) {
    out.push({ t, cmd: { c: "narrar", texto: f.slice(0, LIMITES.texto), ms: duracoes[i] } });
    t += duracoes[i];
  }
  for (const [k, q] of passo.quadro.entries()) {
    const l = linhaDoQuadro(q);
    const quando = Math.round(((k + 1) / Math.max(1, L)) * total * 0.9);
    out.push({ t: Math.min(quando, LIMITES.duracaoMs), cmd: l.formula ? { c: "formula", latex: l.texto.slice(0, LIMITES.latex) } : { c: "quadro", texto: l.texto.slice(0, LIMITES.texto) } });
  }
  if (passo.grafico && !validar(passo.grafico)) out.push({ t: Math.min(total, LIMITES.duracaoMs), cmd: { c: "grafico", grafico: passo.grafico } });
  // ordem estável por instante: narrar vem antes do que ele introduz
  return out.map((e, idx) => ({ e, idx })).sort((a, b) => a.e.t - b.e.t || a.idx - b.idx).map((x) => x.e);
}
