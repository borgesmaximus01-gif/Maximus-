import { acharSimbolo, chamadores, construirGrafo } from "../agente/grafo";
import type { ArquivoFonte, Hipotese, ImpactoSimbolo } from "./tipos";

const TESTE = /(^|\/)(tests?|__tests__|e2e|spec)\/|\.(test|spec)\.[cm]?[jt]sx?$|(^|\/)test_[^/]*\.py$|_test\.py$/i;
export const ehArquivoDeTeste = (caminho: string) => TESTE.test(caminho);

/**
 * Antes de mexer num símbolo: onde ele é definido, quem o usa e QUAIS TESTES o cobrem (consumidores que são arquivos de teste).
 * Usa o grafo de agente/grafo.ts, que é uma aproximação por padrões de texto (não uma árvore sintática): acerta o declarado de forma comum.
 */
export function analisarImpacto(arquivos: ArquivoFonte[], simbolo: string): ImpactoSimbolo {
  const g = construirGrafo(arquivos);
  const definidoEm = [...new Set(acharSimbolo(g, simbolo).filter((s) => s.nome === simbolo).map((s) => s.arquivo))];
  const usos = definidoEm.length ? chamadores(g, simbolo).filter((c) => !c.definidoAqui).map((c) => c.arquivo) : [];
  return { definidoEm, consumidores: usos.filter((a) => !ehArquivoDeTeste(a)), testes: usos.filter(ehArquivoDeTeste) };
}

/**
 * Depuração por hipóteses: cada causa possível PREVÊ o que se deve observar. Observou algo diferente do previsto, a causa sai.
 * Chave que ninguém observou não elimina nada; os valores são comparados com o tipo (1 não é "1").
 * Se não sobrar nenhuma, a lista vazia significa "formule hipóteses novas", e não "escolha uma qualquer".
 */
export function eliminarHipoteses(hipoteses: Hipotese[], observado: Record<string, string | number | boolean>): string[] {
  return hipoteses.filter((h) => Object.entries(h.preve).every(([k, v]) => !(k in observado) || observado[k] === v)).map((h) => h.id);
}
