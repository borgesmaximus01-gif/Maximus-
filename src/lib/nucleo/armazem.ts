import { z } from "zod";

/** Leitura/gravação de listas validadas em localStorage; item inválido é descartado, nunca derruba a tela. */
export type Leitor = Pick<Storage, "getItem"> | undefined;
export type Gravador = Pick<Storage, "setItem"> | undefined;
export const padrao = (): Storage | undefined => (typeof localStorage === "undefined" ? undefined : localStorage);

export function lerLista<T>(chave: string, esquema: z.ZodType<T>, a: Leitor = padrao()): T[] {
  try {
    const bruto = a?.getItem(chave);
    if (!bruto) return [];
    return z.array(z.unknown()).parse(JSON.parse(bruto)).flatMap((x) => { const p = esquema.safeParse(x); return p.success ? [p.data] : []; });
  } catch {
    return [];
  }
}
export function gravarLista(chave: string, lista: unknown[], max: number, a: Gravador = padrao()): boolean {
  try {
    if (!a) return false;
    a.setItem(chave, JSON.stringify(lista.slice(0, max)));
    return true;
  } catch {
    return false;
  }
}
export const novoId = () => (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)).slice(0, 36);
export const isoDia = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
