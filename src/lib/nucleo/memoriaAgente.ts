import { z } from "../zod";
import { POR_ID } from "./agentes";

/**
 * Memória isolada por agente. Cada agente só lê e escreve o próprio espaço (`maximus.mem.<id>`); não existe
 * função que leia o espaço de outro. O conteúdo é DADO: entra no prompt marcado como nota, nunca como instrução.
 * O usuário pode listar, editar e apagar tudo (Perfil/Conexões). Fica só neste navegador; vai ao servidor apenas
 * o necessário para a tarefa em curso, nas mensagens da própria requisição.
 */
export type Armazem = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const Item = z.object({ t: z.string().min(1).max(300), em: z.number().int().nonnegative(), origem: z.string().max(40) }).strict();
export type ItemMemoria = z.infer<typeof Item>;
const Lista = z.array(Item).max(200);
const chaveDe = (id: string) => `maximus.mem.${id}`;

function lerBruto(a: Armazem, id: string): ItemMemoria[] {
  try {
    const p = Lista.safeParse(JSON.parse(a.getItem(chaveDe(id)) ?? "[]"));
    return p.success ? p.data : [];
  } catch {
    return [];
  }
}

export function listar(a: Armazem, id: string): ItemMemoria[] {
  return POR_ID[id] ? lerBruto(a, id) : [];
}

/** Guarda uma nota. Devolve false se o agente não existe, o texto é vazio ou parece tentativa de instrução a outro agente. */
export function lembrar(a: Armazem, id: string, texto: string, origem = "tarefa", agora = Date.now()): boolean {
  const f = POR_ID[id];
  const t = texto.replace(/\s+/g, " ").trim().slice(0, 300);
  if (!f || !t) return false;
  const itens = lerBruto(a, id).filter((x) => x.t !== t);
  itens.push({ t, em: agora, origem: origem.slice(0, 40) });
  const recorte = itens.slice(-f.memoria.maxItens);
  a.setItem(chaveDe(id), JSON.stringify(recorte));
  return true;
}

export function esquecer(a: Armazem, id: string, texto?: string) {
  if (!POR_ID[id]) return;
  if (texto === undefined) return a.removeItem(chaveDe(id));
  a.setItem(chaveDe(id), JSON.stringify(lerBruto(a, id).filter((x) => x.t !== texto)));
}

export function apagarTudo(a: Armazem) {
  for (const id of Object.keys(POR_ID)) a.removeItem(chaveDe(id));
}

/** As notas mais recentes do agente que combinam com a tarefa (palavras em comum), no máximo `n`. */
export function relevantes(a: Armazem, id: string, tarefa: string, n = 4): string[] {
  const alvo = new Set(tarefa.toLowerCase().match(/[\p{L}\d]{4,}/gu) ?? []);
  return lerBruto(a, id)
    .map((x) => ({ x, p: (x.t.toLowerCase().match(/[\p{L}\d]{4,}/gu) ?? []).filter((w) => alvo.has(w)).length }))
    .filter((e) => e.p > 0)
    .sort((m, k) => k.p - m.p || k.x.em - m.x.em)
    .slice(0, n)
    .map((e) => e.x.t);
}

/* ------------------------------------------------------------ ponte com o navegador */
import { analisarIntencao } from "./intencao";
const ls = (): Armazem | null => (typeof localStorage === "undefined" ? null : localStorage);

/** Notas relevantes ao pedido, só dos agentes que provavelmente vão trabalhar nele (até 8). Vão junto da requisição. */
export function notasParaEnvio(texto: string, a: Armazem | null = ls()): Record<string, string[]> {
  if (!a) return {};
  const out: Record<string, string[]> = {};
  for (const id of ["max", "honor", ...analisarIntencao(texto).dominios].slice(0, 8)) {
    const n = relevantes(a, id, texto);
    if (n.length) out[id] = n;
  }
  return out;
}
export function lembrarAgente(id: string, texto: string) {
  const a = ls();
  if (a) lembrar(a, id, texto, "tarefa");
}
