import { z } from "./zod";

/**
 * Estúdio 3D: monte uma cena escrevendo ("crie um cubo vermelho grande à direita"). Os objetos são formas simples,
 * validadas por schema, guardadas no navegador e exportáveis em OBJ e GLB. Tudo aqui é puro (sem three.js).
 */
export const FORMAS = ["cubo", "esfera", "cilindro", "cone", "toro", "plano"] as const;
export type Forma = (typeof FORMAS)[number];
export const MAX_OBJS = 40;
export const LIM = { pos: 6, escMin: 0.2, escMax: 4 } as const;

export const ObjSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]{4,30}$/),
    forma: z.enum(FORMAS),
    cor: z.string().regex(/^#[0-9a-f]{6}$/),
    pos: z.tuple([z.number().min(-LIM.pos).max(LIM.pos), z.number().min(-LIM.pos).max(LIM.pos), z.number().min(-LIM.pos).max(LIM.pos)]),
    esc: z.number().min(LIM.escMin).max(LIM.escMax),
  })
  .strict();
export type Obj = z.infer<typeof ObjSchema>;
export const CenaSchema = z.array(ObjSchema).max(MAX_OBJS);

export const CORES: Record<string, string> = {
  vermelho: "#e0453a", azul: "#3f7be0", verde: "#3fbf6a", amarelo: "#f2d03b", laranja: "#f08a2c", roxo: "#8a5be0", rosa: "#ec6fb0",
  branco: "#f2f5f8", preto: "#1b1f26", cinza: "#8a949f", ciano: "#4fd8ff", dourado: "#f2b544", marrom: "#8a5a3a", bege: "#e8d8b0",
};
export const NOME_COR = (hex: string) => Object.entries(CORES).find(([, h]) => h === hex)?.[0];

const uid = () => `o-${Math.random().toString(36).slice(2, 9)}`;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const arred = (v: number) => Math.round(v * 100) / 100;

export type NovoObj = { forma: Forma; cor?: string; pos?: [number, number, number]; esc?: number };
export function criar(objs: Obj[], n: NovoObj): Obj[] {
  if (objs.length >= MAX_OBJS) return objs;
  // sem posição: coloca ao lado do último objeto para não empilhar tudo no centro
  const i = objs.length;
  const pos = n.pos ?? [clamp(((i % 5) - 2) * 1.6, -LIM.pos, LIM.pos), 0, clamp(Math.floor(i / 5) * 1.6, -LIM.pos, LIM.pos)];
  const esc = clamp(n.esc ?? 1, LIM.escMin, LIM.escMax);
  // apoia no chão: o centro fica na metade da altura (plano fica rente ao chão)
  const alt = n.pos ? pos[1] : n.forma === "plano" ? 0 : esc * 0.5;
  return [...objs, { id: uid(), forma: n.forma, cor: n.cor ?? CORES.dourado, pos: [arred(pos[0]), arred(alt), arred(pos[2])], esc: arred(esc) }];
}

export type Alvo = { forma?: Forma; cor?: string } | "todos";
export function acharAlvo(objs: Obj[], alvo: Alvo): Obj[] {
  if (alvo === "todos") return objs;
  const lista = objs.filter((o) => (!alvo.forma || o.forma === alvo.forma) && (!alvo.cor || o.cor === alvo.cor));
  return lista.length ? [lista[lista.length - 1]] : []; // "o cubo": o mais recente
}

export type Dir = "esquerda" | "direita" | "frente" | "atras" | "cima" | "baixo";
const DIR_VET: Record<Dir, [number, number, number]> = { esquerda: [-1, 0, 0], direita: [1, 0, 0], frente: [0, 0, 1], atras: [0, 0, -1], cima: [0, 1, 0], baixo: [0, -1, 0] };

export function mudar(objs: Obj[], alvo: Alvo, f: { cor?: string; fator?: number; dir?: Dir; passo?: number }): { objs: Obj[]; n: number } {
  const ids = new Set(acharAlvo(objs, alvo).map((o) => o.id));
  if (!ids.size) return { objs, n: 0 };
  return {
    n: ids.size,
    objs: objs.map((o) => {
      if (!ids.has(o.id)) return o;
      const novo = { ...o, pos: [...o.pos] as [number, number, number] };
      if (f.cor) novo.cor = f.cor;
      if (f.fator) novo.esc = arred(clamp(o.esc * f.fator, LIM.escMin, LIM.escMax));
      if (f.dir) {
        const v = DIR_VET[f.dir];
        const p = f.passo ?? 1.5;
        novo.pos = [0, 1, 2].map((k) => arred(clamp(o.pos[k] + v[k] * p, -LIM.pos, LIM.pos))) as [number, number, number];
      }
      return novo;
    }),
  };
}

export function remover(objs: Obj[], alvo: Alvo): { objs: Obj[]; n: number } {
  const ids = new Set(acharAlvo(objs, alvo).map((o) => o.id));
  return { objs: objs.filter((o) => !ids.has(o.id)), n: ids.size };
}

/** Cena de exemplo: uma casinha. */
export function casa(): Obj[] {
  let o: Obj[] = [];
  o = criar(o, { forma: "plano", cor: CORES.verde, pos: [0, 0, 0], esc: 4 });
  o = criar(o, { forma: "cubo", cor: CORES.bege, pos: [0, 0.75, 0], esc: 1.5 });
  o = criar(o, { forma: "cone", cor: CORES.vermelho, pos: [0, 2.0, 0], esc: 1.7 });
  o = criar(o, { forma: "cilindro", cor: CORES.marrom, pos: [2.2, 0.5, 0.6], esc: 0.5 });
  o = criar(o, { forma: "esfera", cor: CORES.verde, pos: [2.2, 1.5, 0.6], esc: 1.1 });
  return o;
}

export function resumo(objs: Obj[]): string {
  if (!objs.length) return "Cena vazia";
  return `${objs.length} ${objs.length === 1 ? "objeto" : "objetos"}`;
}
