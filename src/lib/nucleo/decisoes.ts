import { z } from "zod";
import { gravarLista, lerLista, novoId, type Gravador, type Leitor } from "./armazem";

/**
 * Memória de Decisões: registra o que foi decidido, por quê e o que se esperava, marca uma data de revisão e, depois,
 * o que realmente aconteceu. Serve para aprender com as próprias decisões em vez de reescrever a história.
 */
const Dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const Decisao = z.object({
  id: z.string().max(40),
  titulo: z.string().min(1).max(100),
  contexto: z.string().max(600),
  escolha: z.string().min(1).max(300),
  alternativas: z.array(z.string().max(160)).max(6),
  expectativa: z.string().max(400),
  criada: Dia,
  revisarEm: Dia,
  resultado: z.string().max(600).optional(),
  aprendizado: z.string().max(600).optional(),
  revisada: Dia.optional(),
}).strict();
export type Decisao = z.infer<typeof Decisao>;
export const CHAVE_DECISOES = "maximus.decisoes.v1";
export const MAX_DECISOES = 200;

export const lerDecisoes = (a?: Leitor) => lerLista(CHAVE_DECISOES, Decisao, a);
export const gravarDecisoes = (l: Decisao[], a?: Gravador) => gravarLista(CHAVE_DECISOES, l, MAX_DECISOES, a);

export function registrar(lista: Decisao[], d: Omit<Decisao, "id" | "criada" | "resultado" | "aprendizado" | "revisada">, hoje: string): Decisao[] {
  const nova = Decisao.parse({ ...d, id: novoId(), criada: hoje });
  if (nova.revisarEm < hoje) throw new Error("A data de revisão não pode estar no passado.");
  if (lista.length >= MAX_DECISOES) throw new Error("Limite de decisões atingido: apague as mais antigas.");
  return [nova, ...lista];
}
export function registrarResultado(lista: Decisao[], id: string, resultado: string, aprendizado: string, hoje: string): Decisao[] {
  if (!lista.some((d) => d.id === id)) throw new Error("Decisão não encontrada.");
  return lista.map((d) => (d.id === id ? Decisao.parse({ ...d, resultado, aprendizado, revisada: hoje }) : d));
}
export const apagarDecisao = (l: Decisao[], id: string) => l.filter((d) => d.id !== id);
/** Decisões cuja revisão chegou e que ainda não foram revisadas, as mais atrasadas primeiro. */
export const paraRevisar = (l: Decisao[], hoje: string) => l.filter((d) => !d.revisada && d.revisarEm <= hoje).sort((a, b) => a.revisarEm.localeCompare(b.revisarEm));
