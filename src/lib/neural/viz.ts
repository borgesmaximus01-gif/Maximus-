import type { Memoria } from "./memoria";

/**
 * Ponte entre o painel (React) e a cena 3D: um objeto mutável lido a cada quadro pela cena.
 * Evita passar dados grandes por props e re-renderizar o canvas.
 */
export const viz = {
  versao: 0,
  memoria: null as Memoria | null,
  pensamento: null as { passos: Float64Array[]; inicio: number } | null,
  /** nó destacado por clique ou pelo painel */
  foco: -1,
  /** os eventos do 3D chamam isto (definido pelo painel) */
  aoClicar: null as ((palavra: string) => void) | null,
  aoPassar: null as ((palavra: string | null) => void) | null,
};

export function definirMemoria(m: Memoria | null) {
  viz.memoria = m;
  viz.pensamento = null;
  viz.foco = -1;
  viz.versao++;
}

export function definirPensamento(passos: Float64Array[] | null) {
  viz.pensamento = passos ? { passos, inicio: performance.now() } : null;
}
