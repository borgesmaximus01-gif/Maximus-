import { z } from "../zod";
import { MODE_IDS } from "../security";
import { listarDocs } from "../docs";
import { passagensDoApp } from "./corpus";
import { buscar, construirMemoria, passagensDeTexto, type Memoria, type Passagem } from "./memoria";
import { Roteador, type Exemplo, type Progresso } from "./roteador";
import type { ProgressoEmb } from "./embeddings";
import { listarWeb } from "./web";

/**
 * Estado do Cérebro durante a sessão do navegador: a rede roteadora, a memória treinada e as preferências.
 * Só existe no cliente. O que é salvo (localStorage) são as correções do usuário e uma preferência; nunca texto de páginas ou documentos.
 */
const CHAVE = "maximus.cerebro.v1";
const ConfigSchema = z
  .object({
    extras: z.array(z.object({ texto: z.string().min(1).max(300), modo: z.enum(MODE_IDS) }).strict()).max(200).default([]),
    memoriaNoChat: z.boolean().default(false),
  })
  .strict();
export type Config = z.infer<typeof ConfigSchema>;

export function lerConfig(): Config {
  try {
    const raw = localStorage.getItem(CHAVE);
    const r = ConfigSchema.safeParse(raw ? JSON.parse(raw) : {});
    if (r.success) return r.data;
  } catch {
    /* sem armazenamento: usa o padrão */
  }
  return { extras: [], memoriaNoChat: false };
}
export function salvarConfig(c: Config) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(c));
  } catch {
    /* cheio ou bloqueado: a preferência vale só nesta sessão */
  }
}

type Ouvinte = () => void;
export const sessao = {
  roteador: null as Roteador | null,
  memoria: null as Memoria | null,
  treinandoRoteador: false,
  construindoMemoria: false,
  ouvintes: new Set<Ouvinte>(),
  avisar() {
    this.ouvintes.forEach((f) => f());
  },
};

export const assinar = (f: Ouvinte) => {
  sessao.ouvintes.add(f);
  return () => void sessao.ouvintes.delete(f);
};

let promessaRoteador: Promise<Roteador> | null = null;
export function garantirRoteador(aoProgredir?: (p: Progresso) => void): Promise<Roteador> {
  if (sessao.roteador) return Promise.resolve(sessao.roteador);
  if (!promessaRoteador) {
    sessao.treinandoRoteador = true;
    promessaRoteador = (async () => {
      const r = new Roteador(lerConfig().extras as Exemplo[]);
      await r.treinar(40, (p) => {
        aoProgredir?.(p);
      });
      sessao.roteador = r;
      sessao.treinandoRoteador = false;
      sessao.avisar();
      return r;
    })();
  }
  return promessaRoteador;
}

/** Junta tudo o que o Cérebro conhece: conhecimento do app, documentos do usuário e páginas da web lidas. */
export async function coletarPassagens(): Promise<Passagem[]> {
  const out = passagensDoApp();
  try {
    for (const d of await listarDocs()) out.push(...passagensDeTexto({ fonte: "doc", titulo: d.nome }, d.texto, 480, 60));
  } catch {
    /* sem IndexedDB: segue só com o resto */
  }
  try {
    for (const p of await listarWeb()) out.push(...passagensDeTexto({ fonte: "web", titulo: p.titulo, url: p.url }, p.texto, 480, 80));
  } catch {
    /* idem */
  }
  return out.slice(0, 2500);
}

let emConstrucao: Promise<Memoria> | null = null;
/** (Re)treina a memória. Chamadas simultâneas esperam a mesma construção. */
export function construirTudo(aoProgredir?: (p: ProgressoEmb) => void, refazer = false): Promise<Memoria> {
  if (sessao.memoria && !refazer) return Promise.resolve(sessao.memoria);
  if (emConstrucao) return emConstrucao;
  sessao.construindoMemoria = true;
  sessao.avisar();
  emConstrucao = (async () => {
    try {
      const ps = await coletarPassagens();
      const m = await construirMemoria(ps, { epocas: 30 }, aoProgredir);
      sessao.memoria = m;
      return m;
    } finally {
      sessao.construindoMemoria = false;
      emConstrucao = null;
      sessao.avisar();
    }
  })();
  return emConstrucao;
}

export type TrechoChat = { fonte: "doc" | "web" | "memoria"; titulo: string; trecho: string };
/** Trechos de documentos e páginas do usuário para acompanhar uma pergunta (só se ele ligou a opção). */
export function memoriaParaChat(texto: string): TrechoChat[] {
  const m = sessao.memoria;
  if (!m || !lerConfig().memoriaNoChat) return [];
  return buscar(m, texto, 3, ["doc", "web"])
    .filter((a) => a.score >= 0.3)
    .map((a) => ({ fonte: a.passagem.fonte as "doc" | "web", titulo: a.passagem.titulo.slice(0, 80), trecho: a.passagem.texto.slice(0, 420) }));
}
