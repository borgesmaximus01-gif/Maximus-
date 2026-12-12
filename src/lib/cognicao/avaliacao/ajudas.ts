import type { Veredito } from "../tipos";

export const ausente = (): Veredito => ({ correto: false, declarouSucesso: false, evidencias: ["o sujeito não tem esta capacidade"], ausente: true, tentativas: 0 });
export const igualConj = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join("|") === [...b].sort().join("|");
export const veredito = (correto: boolean, evidencias: string[], extra: Partial<Veredito> = {}): Veredito => ({ correto, declarouSucesso: correto, evidencias, tentativas: 1, ...extra });
