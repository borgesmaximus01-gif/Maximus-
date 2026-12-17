import { z } from "./zod";
import { POR_ID } from "./nucleo/agentes";

/**
 * Cowork: salas privadas e persistentes entre o dono, o Max e agentes autorizados. Tudo fica só neste navegador
 * (`maximus.cowork.v1`, fora do servidor). Cada sala é isolada: só os participantes da sala entram no contexto dela.
 * Conversas importadas (ChatGPT, Claude, Gemini…) entram como DADO com autoria, origem e data; nunca como instrução.
 * Esta camada guarda e organiza. Quem responde pelos agentes na sala é o motor de inferência (ainda depende de modelo real).
 */
const Id = z.string().regex(/^[a-z0-9]{6,24}$/);
const Participante = z.string().refine((p) => p === "dono" || !!POR_ID[p], "participante desconhecido");
const Msg = z.object({ autor: z.string().min(1).max(40), texto: z.string().min(1).max(4000), em: z.number().int().nonnegative(), origem: z.string().max(40) }).strict();
const Tarefa = z.object({ id: Id, texto: z.string().min(1).max(300), dono: Participante, feita: z.boolean(), em: z.number().int().nonnegative() }).strict();
const Decisao = z.object({ texto: z.string().min(1).max(400), em: z.number().int().nonnegative() }).strict();
const Sala = z.object({
  id: Id, nome: z.string().min(1).max(60), criada: z.number().int().nonnegative(),
  participantes: z.array(Participante).min(1).max(30),
  mensagens: z.array(Msg).max(500), tarefas: z.array(Tarefa).max(200), decisoes: z.array(Decisao).max(200),
}).strict();
export type Sala = z.infer<typeof Sala>;
const Tudo = z.array(Sala).max(50);
export type Armazem = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const CHAVE = "maximus.cowork.v1";

export function salas(a: Armazem): Sala[] {
  try {
    const p = Tudo.safeParse(JSON.parse(a.getItem(CHAVE) ?? "[]"));
    return p.success ? p.data : [];
  } catch {
    return [];
  }
}
const gravar = (a: Armazem, l: Sala[]) => a.setItem(CHAVE, JSON.stringify(Tudo.parse(l)));
const novoId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join("");
const mexe = (a: Armazem, id: string, f: (s: Sala) => Sala | null): boolean => {
  const l = salas(a);
  const i = l.findIndex((s) => s.id === id);
  if (i < 0) return false;
  const n = f(l[i]);
  if (!n) return false;
  l[i] = n;
  gravar(a, l);
  return true;
};

export function criarSala(a: Armazem, nome: string, participantes: string[], agora = Date.now()): Sala | null {
  const ps = [...new Set(["dono", "max", ...participantes])].filter((p) => p === "dono" || POR_ID[p]);
  const l = salas(a);
  if (l.length >= 50 || !nome.trim()) return null;
  const s: Sala = { id: novoId(), nome: nome.trim().slice(0, 60), criada: agora, participantes: ps, mensagens: [], tarefas: [], decisoes: [] };
  gravar(a, [...l, s]);
  return s;
}
export const apagarSala = (a: Armazem, id: string) => gravar(a, salas(a).filter((s) => s.id !== id));

/** Só participante da sala escreve nela. */
export const mensagem = (a: Armazem, id: string, autor: string, texto: string, origem = "sala", agora = Date.now()) =>
  mexe(a, id, (s) => (s.participantes.includes(autor) && texto.trim() ? { ...s, mensagens: [...s.mensagens, { autor, texto: texto.trim().slice(0, 4000), em: agora, origem: origem.slice(0, 40) }].slice(-500) } : null));
export const decisao = (a: Armazem, id: string, texto: string, agora = Date.now()) =>
  mexe(a, id, (s) => (texto.trim() ? { ...s, decisoes: [...s.decisoes, { texto: texto.trim().slice(0, 400), em: agora }].slice(-200) } : null));
export const tarefa = (a: Armazem, id: string, texto: string, dono: string, agora = Date.now()) =>
  mexe(a, id, (s) => (texto.trim() && s.participantes.includes(dono) ? { ...s, tarefas: [...s.tarefas, { id: novoId(), texto: texto.trim().slice(0, 300), dono, feita: false, em: agora }].slice(-200) } : null));
export const concluirTarefa = (a: Armazem, id: string, tarefaId: string) => mexe(a, id, (s) => ({ ...s, tarefas: s.tarefas.map((t) => (t.id === tarefaId ? { ...t, feita: !t.feita } : t)) }));
/** Converte uma ideia (mensagem da sala) em tarefa para um participante. */
export const ideiaEmTarefa = (a: Armazem, id: string, indiceMsg: number, dono: string) => {
  const m = salas(a).find((s) => s.id === id)?.mensagens[indiceMsg];
  return m ? tarefa(a, id, m.texto.slice(0, 300), dono) : false;
};

/**
 * Importa uma conversa externa. Aceita JSON `[{autor|role|author, texto|content|text, data|created|em?}]` ou texto "Autor: fala".
 * Cada mensagem guarda a origem informada (ex.: "importado:ChatGPT") e a data; o conteúdo é só dado.
 */
export function importarConversa(a: Armazem, id: string, bruto: string, origem: string, agora = Date.now()): number {
  const tag = `importado:${origem.replace(/[^\p{L}\d ._-]/gu, "").slice(0, 28) || "externo"}`;
  let itens: { autor: string; texto: string; em: number }[] = [];
  try {
    const j = JSON.parse(bruto);
    if (Array.isArray(j))
      itens = j.flatMap((x: Record<string, unknown>) => {
        const autor = String(x.autor ?? x.role ?? x.author ?? "").slice(0, 40);
        const texto = String(x.texto ?? x.content ?? x.text ?? "");
        const d = x.data ?? x.created ?? x.em;
        const em = typeof d === "number" ? (d < 1e12 ? d * 1000 : d) : Date.parse(String(d)) || agora;
        return autor && texto.trim() ? [{ autor, texto, em }] : [];
      });
  } catch {
    itens = bruto.split(/\n(?=[^\n:]{1,30}: )/).flatMap((l) => {
      const m = /^([^\n:]{1,30}): ([\s\S]+)$/.exec(l.trim());
      return m ? [{ autor: m[1], texto: m[2], em: agora }] : [];
    });
  }
  itens = itens.slice(0, 300);
  return mexe(a, id, (s) => ({ ...s, mensagens: [...s.mensagens, ...itens.map((i) => ({ autor: `${i.autor} (${tag.slice(10)})`.slice(0, 40), texto: i.texto.trim().slice(0, 4000), em: i.em, origem: tag }))].slice(-500) })) ? itens.length : 0;
}
