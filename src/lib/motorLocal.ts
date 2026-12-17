import { z } from "./zod";

/**
 * Cliente do motor local (motor/maximus_motor.py): roda NO computador do usuário, em 127.0.0.1:47810.
 * É ele que fala com modelos locais (Ollama, LM Studio, OpenJarvis) e com DSPy, sem passar pelo servidor do site.
 * O token do pareamento fica só neste navegador (`maximus.motor.v1`), fora do backup e do cofre.
 */
export const PORTA_MOTOR = 47810;
const CHAVE_LS = "maximus.motor.v1";
const Cred = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{32,128}$/), porta: z.number().int().min(1024).max(65535) }).strict();
export type CredMotor = z.infer<typeof Cred>;

export function lerCredMotor(): CredMotor | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const p = Cred.safeParse(JSON.parse(localStorage.getItem(CHAVE_LS) ?? "null"));
    return p.success ? p.data : null;
  } catch {
    return null;
  }
}
export const salvarCredMotor = (c: CredMotor) => {
  const p = Cred.safeParse(c);
  if (p.success) localStorage.setItem(CHAVE_LS, JSON.stringify(p.data));
  return p.success;
};
export const esquecerMotor = () => localStorage.removeItem(CHAVE_LS);

const Saude = z.object({
  versao: z.string(),
  provedores: z.record(z.string(), z.object({ chave: z.boolean().optional(), alcancavel: z.boolean().optional(), modelos: z.array(z.string()).optional(), detalhes: z.array(z.object({ nome: z.string(), gb: z.number().optional(), params: z.string().optional(), quant: z.string().optional() })).optional() }).passthrough()),
  openjarvis: z.object({ instalado: z.boolean(), versao: z.string().optional(), licenca: z.string().optional() }).passthrough(),
  dspy: z.object({ instalado: z.boolean(), versao: z.string().optional() }).passthrough(),
});
export type SaudeMotor = z.infer<typeof Saude>;
const Teste = z.object({ prov: z.string(), modelo: z.string(), estado: z.enum(["ok", "falhou"]), ms: z.number().optional(), acertou: z.boolean().optional(), status: z.number().optional(), motivo: z.string().optional() });
export type TesteMotor = z.infer<typeof Teste>;

async function chamar(c: CredMotor, caminho: string, corpo?: unknown): Promise<unknown> {
  const r = await fetch(`http://127.0.0.1:${c.porta}${caminho}`, {
    method: corpo === undefined ? "GET" : "POST",
    headers: { "x-maximus-motor": c.token, ...(corpo === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!r.ok) throw new Error(r.status === 401 ? "Token do motor recusado." : `O motor respondeu ${r.status}.`);
  return r.json();
}

/** O que o motor tem de fato neste computador (chaves presentes, motores locais alcançáveis, OpenJarvis, DSPy). */
export async function saudeMotor(c: CredMotor): Promise<SaudeMotor> {
  const p = Saude.safeParse(await chamar(c, "/saude"));
  if (!p.success) throw new Error("Resposta do motor fora do formato.");
  return p.data;
}
/** Inferência real de teste num modelo: o motor carrega, pergunta, mede e confere a resposta. */
export async function testarNoMotor(c: CredMotor, prov: string, modelo: string): Promise<TesteMotor> {
  const p = Teste.safeParse(await chamar(c, "/testar", { prov, modelo }));
  if (!p.success) throw new Error("Resposta do motor fora do formato.");
  return p.data;
}

const Inferencia = z.object({ texto: z.string().min(1), ms: z.number().optional() });
/** Inferência real no motor: o motor chama o provedor/modelo com as chaves do SEU computador. */
export async function inferirNoMotor(c: CredMotor, prov: string, modelo: string, mensagens: { role: "system" | "user" | "assistant"; content: string }[], signal?: AbortSignal): Promise<{ texto: string; ms?: number }> {
  const r = await fetch(`http://127.0.0.1:${c.porta}/inferir`, {
    method: "POST",
    headers: { "x-maximus-motor": c.token, "Content-Type": "application/json" },
    body: JSON.stringify({ prov, modelo, mensagens, max_tokens: 1500 }),
    signal: signal ?? AbortSignal.timeout(120_000),
  });
  if (!r.ok) {
    let motivo = "";
    try {
      motivo = String(((await r.json()) as { erro?: string }).erro ?? "").slice(0, 120);
    } catch {}
    throw new Error(r.status === 401 && !motivo ? "Token do motor recusado." : motivo || `O motor respondeu ${r.status}.`);
  }
  const p = Inferencia.safeParse(await r.json());
  if (!p.success) throw new Error("Resposta do motor fora do formato.");
  return p.data;
}

/** Escolhe, entre o que o motor realmente tem (chave presente ou motor local alcançável), o melhor destino. Nada é presumido. */
const CHAVE_PREF = "maximus.motor.pref.v1";
export type Preferencia = "local" | "nuvem";
/** Padrão "local": Ollama/LM Studio primeiro (grátis, privado, sem cota). "nuvem" prefere provedores com chave. */
export function lerPreferencia(): Preferencia {
  try {
    return localStorage.getItem(CHAVE_PREF) === "nuvem" ? "nuvem" : "local";
  } catch {
    return "local";
  }
}
export const salvarPreferencia = (p: Preferencia) => localStorage.setItem(CHAVE_PREF, p);

const CHAVE_MODELOS = "maximus.motor.modelos.v1";
export type ModeloLocal = { prov: string; modelo: string; params: string; gb?: number };
/** Último inventário confirmado pelo motor (para o roteador e a tabela do ecossistema mostrarem os modelos locais). */
export function guardarModelosLocais(s: SaudeMotor) {
  const l: ModeloLocal[] = [];
  for (const p of ["ollama", "lmstudio"]) {
    const i = s.provedores[p];
    for (const m of i?.modelos ?? []) {
      const d = i?.detalhes?.find((x) => x.nome === m);
      l.push({ prov: p, modelo: m, params: d?.params ?? "?", ...(d?.gb !== undefined ? { gb: d.gb } : {}) });
    }
  }
  localStorage.setItem(CHAVE_MODELOS, JSON.stringify(l.slice(0, 50)));
}
export function modelosLocaisConhecidos(): ModeloLocal[] {
  try {
    const j = JSON.parse(localStorage.getItem(CHAVE_MODELOS) ?? "[]");
    return Array.isArray(j) ? j.filter((x) => x && typeof x.prov === "string" && typeof x.modelo === "string").slice(0, 50) : [];
  } catch {
    return [];
  }
}

export function escolherDestino(s: SaudeMotor, pref: Preferencia = "local"): { prov: string; modelo: string } | null {
  const nuvem = ["groq", "nvidia", "openrouter", "gemini"], local = ["ollama", "lmstudio"];
  const ordem = pref === "local" ? [...local, ...nuvem] : [...nuvem, ...local];
  const padrao: Record<string, string> = { groq: "openai/gpt-oss-120b", nvidia: "nvidia/nemotron-3-ultra-550b-a55b", openrouter: "nvidia/nemotron-3-ultra-550b-a55b:free", gemini: "gemini-flash-latest" };
  for (const p of ordem) {
    const i = s.provedores[p];
    if (!i) continue;
    if (p === "ollama" || p === "lmstudio") {
      if (i.alcancavel && i.modelos?.[0]) return { prov: p, modelo: i.modelos[0] };
    } else if (i.chave) return { prov: p, modelo: padrao[p] };
  }
  return null;
}

/* ---------------------------------------------------------------- controle do computador (escopo e aprovação ficam no motor) */
const Estado = z.object({
  pastas: z.array(z.string()), comandos: z.array(z.array(z.string())), tela: z.boolean().default(false), parado: z.boolean(), ocupado: z.boolean(),
  pendentes: z.array(z.object({ id: z.string(), tipo: z.string(), resumo: z.string(), aprovado: z.boolean() })),
});
export type EstadoPc = z.infer<typeof Estado>;
export type ItemAuditoria = { em: number; tipo: string; alvo: string; decisao: string };
export type PropostaPc = { tipo: "listar" | "ler"; caminho: string } | { tipo: "escrever"; caminho: string; conteudo: string } | { tipo: "executar"; comando: string[] }
  | { tipo: "tela_ver" } | { tipo: "tela_clicar"; x: number; y: number; botao?: "left" | "right"; duplo?: boolean } | { tipo: "tela_digitar"; texto: string } | { tipo: "tela_tecla"; teclas: string } | { tipo: "tela_rolar"; passos: number };

async function pcChamar(c: CredMotor, caminho: string, corpo?: unknown): Promise<unknown> {
  const r = await fetch(`http://127.0.0.1:${c.porta}/computador/${caminho}`, {
    method: corpo === undefined ? "GET" : "POST",
    headers: { "x-maximus-motor": c.token, ...(corpo === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }),
    signal: AbortSignal.timeout(90_000),
  });
  const j = (await r.json().catch(() => ({}))) as { erro?: string };
  if (!r.ok) throw new Error(String(j.erro ?? `O motor respondeu ${r.status}.`).slice(0, 160));
  return j;
}
export async function estadoPc(c: CredMotor): Promise<EstadoPc> {
  const p = Estado.safeParse(await pcChamar(c, "estado"));
  if (!p.success) throw new Error("Resposta do motor fora do formato.");
  return p.data;
}
export const auditoriaPc = async (c: CredMotor): Promise<ItemAuditoria[]> => {
  const j = (await pcChamar(c, "auditoria")) as { itens?: ItemAuditoria[] };
  return Array.isArray(j.itens) ? j.itens.slice(-100) : [];
};
export const proporPc = (c: CredMotor, p: PropostaPc) => pcChamar(c, "propor", p) as Promise<{ livre: boolean; id?: string; resumo?: string; itens?: string[]; texto?: string }>;
export const aprovarPc = (c: CredMotor, id: string) => pcChamar(c, "aprovar", { id });
export const recusarPc = (c: CredMotor, id: string) => pcChamar(c, "recusar", { id });
export const executarPc = (c: CredMotor, id: string) => pcChamar(c, "executar", { id }) as Promise<{ feito?: boolean; codigo?: number; saida?: string; interrompido?: boolean; copia?: string | null; png_base64?: string; largura?: number; altura?: number }>;
export const pararPc = (c: CredMotor) => pcChamar(c, "parar", {});
export const retomarPc = (c: CredMotor) => pcChamar(c, "retomar", {});

/* ---------------------------------------------------------------- tarefas persistentes (fila com checkpoints no motor) */
export type PassoTarefa = { id: string; tipo: "inferir" | "ler" | "esperar" | "aprovar"; estado: "pendente" | "rodando" | "ok" | "falhou" | "aguardando" | "cancelado"; saida: string; tentativas: number };
export type TarefaMotor = { id: string; objetivo: string; estado: string; criado: number; checkpoint: number; passos: PassoTarefa[] };
async function tarChamar(c: CredMotor, caminho: string, corpo?: unknown): Promise<unknown> {
  const r = await fetch(`http://127.0.0.1:${c.porta}/tarefas/${caminho}`, {
    method: corpo === undefined ? "GET" : "POST",
    headers: { "x-maximus-motor": c.token, ...(corpo === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }),
    signal: AbortSignal.timeout(30_000),
  });
  const j = (await r.json().catch(() => ({}))) as { erro?: string };
  if (!r.ok) throw new Error(String(j.erro ?? `O motor respondeu ${r.status}.`).slice(0, 160));
  return j;
}
export const listarTarefas = async (c: CredMotor) => {
  const j = (await tarChamar(c, "listar")) as { tarefas?: TarefaMotor[]; trabalhador?: boolean };
  return { tarefas: Array.isArray(j.tarefas) ? j.tarefas.slice(0, 50) : [], trabalhador: j.trabalhador === true };
};
export const criarTarefa = (c: CredMotor, objetivo: string, prompts: string[], aprovarAntesDoUltimo = false) => {
  const passos: Record<string, unknown>[] = [];
  prompts.slice(0, 18).forEach((prompt, i) => {
    const ant = passos.length ? [String(passos[passos.length - 1].id)] : [];
    if (aprovarAntesDoUltimo && i === prompts.length - 1 && i > 0) passos.push({ id: "aprova", tipo: "aprovar", motivo: "Liberar o último passo?", depende: ant });
    passos.push({ id: `p${i + 1}`, tipo: "inferir", prompt, depende: passos.length ? [String(passos[passos.length - 1].id)] : [] });
  });
  return tarChamar(c, "criar", { objetivo, passos });
};
export const cancelarTarefa = (c: CredMotor, id: string) => tarChamar(c, "cancelar", { id });
export const aprovarPassoTarefa = (c: CredMotor, id: string, passo: string) => tarChamar(c, "aprovar", { id, passo });

const Algebra = z.object({ operacao: z.string(), resultado: z.string(), latex: z.string(), motor: z.string() });
/** Álgebra simbólica real (SymPy) no motor local; a expressão é validada no motor, nunca executada como código. */
export async function algebraSimbolica(c: CredMotor, operacao: "simplificar" | "derivar" | "integrar" | "resolver" | "expandir" | "fatorar", expressao: string, variavel = "x") {
  return Algebra.parse(await chamar(c, "/matematica/simbolica", { operacao, expressao, variavel }));
}

const NoRemoto = z.object({ id: z.string(), tipo: z.string(), host: z.string(), modelos: z.array(z.string()), cota: z.string(), chave: z.boolean().nullable(), variavel: z.string().nullable() });
export type NoRemoto = z.infer<typeof NoRemoto>;
const Tentativa = z.object({ no: z.string(), status: z.number(), motivo: z.string() });
const RespostaNo = z.object({ texto: z.string(), ms: z.number(), no: z.string(), modelo: z.string(), tentativas: z.array(Tentativa).optional(), fallback: z.boolean().optional() });
export type RespostaNo = z.infer<typeof RespostaNo>;

/** Nós externos (RAM/GPU de outras máquinas, só camadas gratuitas), declarados pelo dono no arquivo do motor. */
export async function listarNos(c: CredMotor): Promise<NoRemoto[]> {
  return z.object({ nos: z.array(NoRemoto) }).parse(await chamar(c, "/nos/listar")).nos;
}
type Msg = { role: "system" | "user" | "assistant"; content: string };
/** Tenta os nós na ordem dada; o fallback é explícito (cada falha volta em `tentativas`). */
export async function rotearNos(c: CredMotor, preferencias: { no: string; modelo: string }[], mensagens: Msg[], id: string): Promise<RespostaNo> {
  return RespostaNo.parse(await chamar(c, "/nos/rotear", { preferencias, mensagens, id }));
}
export const cancelarNos = (c: CredMotor, id: string) => chamar(c, "/nos/cancelar", { id });
