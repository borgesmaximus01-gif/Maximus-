import { linhaDoQuadro, type Curso, type Pergunta } from "../aula";

/**
 * Método da aula: primeiro a exposição completa (todos os passos, sem pergunta avaliativa no meio), depois a síntese
 * e só então as perguntas. O aluno pode interromper por dúvida a qualquer momento (isso não é avaliação).
 */
export type Fase = "exposicao" | "avaliacao";

export type ItemSintese = { passo: number; titulo: string; pontos: { texto: string; formula: boolean }[] };
export type ItemPergunta = { passo: number; titulo: string; pergunta: Pergunta };

/** Resumo do que foi ensinado, na ordem da exposição: o título de cada passo e o que foi ao quadro. */
export const sinteseDoCurso = (c: Curso): ItemSintese[] =>
  c.passos.map((p, passo) => ({ passo, titulo: p.titulo, pontos: p.quadro.map(linhaDoQuadro).map((l) => ({ texto: l.texto, formula: l.formula })) }));

/** As perguntas do curso, na ordem dos passos, todas reservadas para depois da exposição. */
export const perguntasDoCurso = (c: Curso): ItemPergunta[] =>
  c.passos.flatMap((p, passo) => (p.pergunta ? [{ passo, titulo: p.titulo, pergunta: p.pergunta }] : []));

/** Depois do último passo da exposição: vai à avaliação se houver perguntas; senão encerra. */
export const depoisDaExposicao = (c: Curso): "avaliacao" | "fim" => (perguntasDoCurso(c).length ? "avaliacao" : "fim");
