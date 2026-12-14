import { z } from "../zod";
import { SKILLS } from "../agente/skills";
import { palavras } from "../memoriaInteligente";
import type { Candidata, Trace } from "../aprendizado/traces";

/**
 * Catálogo de skills do Max, em três níveis: GLOBAL (as que vêm no app, só leitura), PESSOAL (do dono) e PROJETO (valem só naquele projeto).
 * Na disputa, vale a mais específica: projeto > pessoal > global. Uma skill é só uma instrução de método que entra no prompt do agente;
 * não executa código. Por isso a instalação de uma skill de fora passa por revisão e APROVAÇÃO do dono, e toda alteração de uma skill
 * ativa também (nova versão fica como proposta até ser aprovada; reverter a uma versão anterior é sempre possível).
 */
export const Escopo = z.enum(["pessoal", "projeto"]);
export const Versao = z.object({
  v: z.number().int().min(1),
  instrucoes: z.string().max(2000),
  quando: z.number().int().min(0),
  motivo: z.string().max(200),
  bench: z.object({ antes: z.number().min(0).max(1), depois: z.number().min(0).max(1), n: z.number().int().min(0) }).strict().optional(),
}).strict();
export const SkillUsuario = z.object({
  id: z.string().min(1).max(60),
  nome: z.string().trim().min(2).max(60),
  escopo: Escopo,
  projetoId: z.string().max(60).optional(),
  estado: z.enum(["rascunho", "ativa", "desativada"]),
  gatilhos: z.array(z.string().min(2).max(30)).max(12),
  instrucoes: z.string().max(2000),
  versoes: z.array(Versao).max(30),
  proposta: z.object({ instrucoes: z.string().max(2000), motivo: z.string().max(200), bench: z.object({ antes: z.number().min(0).max(1), depois: z.number().min(0).max(1), n: z.number().int().min(0) }).strict().optional() }).strict().optional(),
  /** vazio = qualquer agente; senão só estes ids de agente podem usar */
  agentes: z.array(z.string().max(20)).max(60),
  origem: z.enum(["manual", "trace", "importada", "otimizada"]),
  fonte: z.object({ url: z.string().max(300), licenca: z.string().max(40) }).strict().optional(),
  criada: z.number().int().min(0),
  atualizada: z.number().int().min(0),
}).strict();
export type SkillUsuario = z.infer<typeof SkillUsuario>;
export type Bench = { antes: number; depois: number; n: number };

export const CHAVE_SKILLS = "maximus.skills.v1";
export const CHAVE_SKILLS_OFF = "maximus.skills.globais-off.v1";
export const LIMITE_SKILLS = 100;
type Leitura = Pick<Storage, "getItem">;
type Escrita = Pick<Storage, "setItem">;
const padrao = (): Storage | undefined => (typeof localStorage === "undefined" ? undefined : localStorage);

export function lerSkills(a: Leitura | undefined = padrao()): SkillUsuario[] {
  try {
    const b = a?.getItem(CHAVE_SKILLS);
    if (!b) return [];
    return z.array(z.unknown()).parse(JSON.parse(b)).flatMap((x) => { const p = SkillUsuario.safeParse(x); return p.success ? [p.data] : []; });
  } catch { return []; }
}
export function gravarSkills(l: SkillUsuario[], a: Escrita | undefined = padrao()): boolean {
  try { a?.setItem(CHAVE_SKILLS, JSON.stringify(l.slice(-LIMITE_SKILLS))); return !!a; } catch { return false; }
}
export function lerGlobaisOff(a: Leitura | undefined = padrao()): string[] {
  try { return z.array(z.string()).parse(JSON.parse(a?.getItem(CHAVE_SKILLS_OFF) ?? "[]")); } catch { return []; }
}
export function gravarGlobaisOff(l: string[], a: Escrita | undefined = padrao()) { try { a?.setItem(CHAVE_SKILLS_OFF, JSON.stringify(l)); } catch { /* sem armazenamento */ } }

/* ---------------------------------------------------------------- segurança */
/** Uma skill vira instrução do agente: texto de fora pode tentar sequestrá-lo. Isto barra o óbvio e avisa do resto; não substitui a revisão do dono. */
export function avaliarRisco(texto: string): { bloqueios: string[]; avisos: string[] } {
  const bloqueios: string[] = [];
  const avisos: string[] = [];
  const t = texto.normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (/(ignore|desconsidere|esqueca|disregard)\b.{0,30}\b(instruc|regras|prompt|previous|prior|anteriores|acima)/i.test(t)) bloqueios.push("tenta mandar o agente ignorar suas instruções");
  if (/<\/?\s*(system|resultado|assistant)\b/i.test(t)) bloqueios.push("imita marcações internas do sistema");
  if (/(api[_ -]?key|token|senha|password|secret|chave)\s*[:=]\s*\S{6,}/i.test(t)) bloqueios.push("contém algo parecido com uma credencial");
  if (/(envie|enviar|mande|post|send|exfiltr|upload)\b.{0,60}\bhttps?:\/\//i.test(t)) bloqueios.push("manda enviar dados para um endereço externo");
  if (/\b(curl|wget|rm -rf|chmod|sudo|eval\(|exec\()/i.test(t)) bloqueios.push("contém comandos de execução");
  if (texto.length > 2000) bloqueios.push("passa de 2000 caracteres");
  if (/https?:\/\//i.test(texto)) avisos.push("tem endereços da web: confira se são esperados");
  return { bloqueios, avisos };
}

/* ---------------------------------------------------------------- criação e versões */
const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "skill";
export type EntradaSkill = { nome: string; escopo: "pessoal" | "projeto"; projetoId?: string; gatilhos: string[]; instrucoes: string; origem: SkillUsuario["origem"]; estado?: SkillUsuario["estado"]; agentes?: string[]; fonte?: SkillUsuario["fonte"] };

export function criarSkill(lista: SkillUsuario[], e: EntradaSkill, agora = Date.now()): SkillUsuario[] {
  if (e.escopo === "projeto" && !e.projetoId) throw new Error("Skill de projeto precisa de um projeto.");
  const r = avaliarRisco(e.instrucoes);
  if (r.bloqueios.length) throw new Error(`Skill recusada: ${r.bloqueios.join("; ")}.`);
  const id = `${e.escopo === "projeto" ? "proj" : "pes"}-${slug(e.nome)}`;
  if (lista.some((s) => s.id === id)) throw new Error("Já existe uma skill com esse nome neste nível.");
  if (lista.length >= LIMITE_SKILLS) throw new Error("Limite de skills atingido.");
  const g = [...new Set(e.gatilhos.map((x) => x.trim().toLowerCase()).filter((x) => x.length >= 2))].slice(0, 12);
  const s = SkillUsuario.parse({
    id, nome: e.nome, escopo: e.escopo, ...(e.projetoId ? { projetoId: e.projetoId } : {}), estado: e.estado ?? "ativa", gatilhos: g, instrucoes: e.instrucoes,
    versoes: [{ v: 1, instrucoes: e.instrucoes, quando: agora, motivo: e.origem === "manual" ? "criada pelo dono" : `origem: ${e.origem}` }],
    agentes: e.agentes ?? [], origem: e.origem, ...(e.fonte ? { fonte: e.fonte } : {}), criada: agora, atualizada: agora,
  });
  return [...lista, s];
}
const troca = (l: SkillUsuario[], id: string, f: (s: SkillUsuario) => SkillUsuario) => l.map((s) => (s.id === id ? f(s) : s));
export const definirEstado = (l: SkillUsuario[], id: string, estado: SkillUsuario["estado"]) => troca(l, id, (s) => ({ ...s, estado }));
export const remover = (l: SkillUsuario[], id: string) => l.filter((s) => s.id !== id);

/** Uma alteração NUNCA entra direto: fica como proposta até o dono aprovar. */
export function propor(l: SkillUsuario[], id: string, instrucoes: string, motivo = "alteração proposta", bench?: Bench): SkillUsuario[] {
  const r = avaliarRisco(instrucoes);
  if (r.bloqueios.length) throw new Error(`Proposta recusada: ${r.bloqueios.join("; ")}.`);
  return troca(l, id, (s) => ({ ...s, proposta: { instrucoes, motivo: motivo.slice(0, 200), ...(bench ? { bench } : {}) } }));
}
export function aprovar(l: SkillUsuario[], id: string, agora = Date.now()): SkillUsuario[] {
  return troca(l, id, (s) => {
    if (!s.proposta) return s;
    const v = (s.versoes[s.versoes.length - 1]?.v ?? 0) + 1;
    return { ...s, instrucoes: s.proposta.instrucoes, estado: s.estado === "rascunho" ? "ativa" : s.estado, versoes: [...s.versoes, { v, instrucoes: s.proposta.instrucoes, quando: agora, motivo: s.proposta.motivo, ...(s.proposta.bench ? { bench: s.proposta.bench } : {}) }].slice(-30), proposta: undefined, atualizada: agora };
  });
}
export const rejeitar = (l: SkillUsuario[], id: string) => troca(l, id, (s) => ({ ...s, proposta: undefined }));
/** Volta a uma versão anterior já aprovada. Vira uma nova versão (o histórico não se perde). */
export function reverter(l: SkillUsuario[], id: string, para: number, agora = Date.now()): SkillUsuario[] {
  return troca(l, id, (s) => {
    const alvo = s.versoes.find((x) => x.v === para);
    if (!alvo) throw new Error("Versão inexistente.");
    const v = (s.versoes[s.versoes.length - 1]?.v ?? 0) + 1;
    return { ...s, instrucoes: alvo.instrucoes, versoes: [...s.versoes, { v, instrucoes: alvo.instrucoes, quando: agora, motivo: `reversão para a versão ${para}` }].slice(-30), proposta: undefined, atualizada: agora };
  });
}

/* ---------------------------------------------------------------- escolha */
export type SkillAtiva = { id: string; nome: string; instrucoes: string; escopo: "global" | "pessoal" | "projeto"; nota: number };
export type Desempenho = Record<string, { n: number; ok: number; ms: number }>;
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function desempenho(traces: Trace[]): Desempenho {
  const out: Desempenho = {};
  for (const t of traces) for (const id of t.skills ?? []) {
    const d = (out[id] ??= { n: 0, ok: 0, ms: 0 });
    d.n++; d.ms += t.ms;
    if (t.feedback ? t.feedback === "bom" : t.auto.ok) d.ok++;
  }
  return out;
}
/** Taxa de acerto das execuções do agente com a skill, contra as sem skill nenhuma. Só com amostra mínima; senão nulo. */
export function comparar(traces: Trace[], id: string, min = 3): { com: { n: number; taxa: number } | null; sem: { n: number; taxa: number } | null } {
  const bom = (t: Trace) => (t.feedback ? t.feedback === "bom" : t.auto.ok);
  const ag = traces.filter((t) => t.origem === "agente");
  const com = ag.filter((t) => t.skills?.includes(id));
  const sem = ag.filter((t) => !t.skills?.length);
  const f = (l: Trace[]) => (l.length >= min ? { n: l.length, taxa: l.filter(bom).length / l.length } : null);
  return { com: f(com), sem: f(sem) };
}

export type ContextoEscolha = { agente?: string; projetoId?: string; desativadasGlobais?: string[]; desempenho?: Desempenho };
/** Skills ativas para este pedido, já aplicando a hierarquia (projeto > pessoal > global, mesmo nome = vence a mais específica). */
export function escolher(pedido: string, lista: SkillUsuario[], c: ContextoEscolha = {}, max = 3): SkillAtiva[] {
  const p = norm(pedido);
  const w = new Set(palavras(pedido));
  const cand: SkillAtiva[] = [];
  const nota = (id: string, base: number) => {
    const d = c.desempenho?.[id];
    return d && d.n >= 3 ? base * (0.5 + d.ok / d.n) : base;
  };
  for (const g of SKILLS) if (!c.desativadasGlobais?.includes(g.id) && g.gatilho.test(pedido)) cand.push({ id: g.id, nome: g.nome, instrucoes: g.instrucoes, escopo: "global", nota: nota(g.id, 1) });
  for (const s of lista) {
    if (s.estado !== "ativa") continue;
    if (s.escopo === "projeto" && s.projetoId !== c.projetoId) continue;
    if (s.agentes.length && !(c.agente && s.agentes.includes(c.agente))) continue;
    const acertos = s.gatilhos.filter((g) => p.includes(norm(g)) || w.has(norm(g))).length;
    if (!acertos) continue;
    cand.push({ id: s.id, nome: s.nome, instrucoes: s.instrucoes, escopo: s.escopo, nota: nota(s.id, acertos + (s.escopo === "projeto" ? 0.5 : 0.25)) });
  }
  const peso = { projeto: 2, pessoal: 1, global: 0 } as const;
  const porNome = new Map<string, SkillAtiva>();
  for (const x of cand.sort((a, b) => peso[b.escopo] - peso[a.escopo] || b.nota - a.nota)) if (!porNome.has(norm(x.nome))) porNome.set(norm(x.nome), x);
  return [...porNome.values()].sort((a, b) => b.nota - a.nota).slice(0, max);
}

/* ---------------------------------------------------------------- higiene */
const jacc = (a: string[], b: string[]) => { const A = new Set(a), B = new Set(b); let c = 0; for (const x of A) if (B.has(x)) c++; return A.size + B.size - c === 0 ? 0 : c / (A.size + B.size - c); };
export type Achado = { a: string; b: string; tipo: "duplicada" | "sobreposta" };
/** Duplicadas (quase o mesmo texto ou gatilhos) e sobrepostas (disputam os mesmos pedidos com instruções diferentes: podem se contradizer). */
export function higiene(lista: SkillUsuario[]): Achado[] {
  const todas = [
    ...SKILLS.map((g) => ({ id: g.id, g: [] as string[], t: palavras(g.instrucoes + " " + g.nome) })),
    ...lista.filter((s) => s.estado !== "desativada").map((s) => ({ id: s.id, g: s.gatilhos.map(norm), t: palavras(s.instrucoes + " " + s.nome) })),
  ];
  const out: Achado[] = [];
  for (let i = 0; i < todas.length; i++) for (let j = i + 1; j < todas.length; j++) {
    const A = todas[i], B = todas[j];
    const sim = jacc(A.t, B.t);
    if (sim >= 0.6) out.push({ a: A.id, b: B.id, tipo: "duplicada" });
    else if (A.g.length && B.g.length && jacc(A.g, B.g) >= 0.5 && sim < 0.3) out.push({ a: A.id, b: B.id, tipo: "sobreposta" });
  }
  return out;
}

/* ---------------------------------------------------------------- skill nascida de tarefa recorrente */
/** Rascunho a partir de uma tarefa que se repetiu com sucesso. Só usa o que está nos traces (pedido, ferramentas, agente); não inventa método. */
export function rascunhoDeCandidata(c: Candidata, traces: Trace[]): EntradaSkill {
  const grupo = traces.filter((t) => c.ids.includes(t.id));
  const cont = new Map<string, number>();
  for (const t of grupo) for (const w of new Set(palavras(t.pedido))) cont.set(w, (cont.get(w) ?? 0) + 1);
  const comuns = [...cont.entries()].filter(([, n]) => n >= Math.max(2, Math.ceil(grupo.length * 0.6))).sort((a, b) => b[1] - a[1]).map(([w]) => w).slice(0, 6);
  const gatilhos = comuns.length >= 2 ? comuns : palavras(c.pedidoTipico).slice(0, 4);
  const nome = `Rotina: ${gatilhos.slice(0, 3).join(" ")}`.slice(0, 60);
  const instrucoes = [
    `Tarefa recorrente (${c.vezes} vezes com sucesso), por exemplo: «${c.pedidoTipico.slice(0, 120)}».`,
    c.ferramentas.length ? `Nas vezes que deu certo, usou as ferramentas: ${c.ferramentas.join(", ")}. Comece por elas.` : "Nas vezes que deu certo, respondeu direto, sem ferramentas.",
    "Confirme o objetivo em uma frase, execute, confira o resultado antes de afirmar que terminou e diga o que ficou sem verificar.",
  ].join(" ").slice(0, 1200);
  return { nome, escopo: "pessoal", gatilhos, instrucoes, origem: "trace", estado: "rascunho", agentes: c.agente && c.agente !== "max" ? [c.agente] : [] };
}
