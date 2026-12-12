import { norm } from "./commands";

/** Pontuação de busca difusa para a paleta de comandos: prefixo > início de palavra > trecho > letras em ordem. */
export function pontuar(consulta: string, texto: string, extra = ""): number {
  const q = norm(consulta).trim();
  if (!q) return 1;
  const t = norm(texto);
  const e = norm(extra);
  let melhor = 0;
  for (const [alvo, peso] of [[t, 1], [e, 0.5]] as const) {
    if (!alvo) continue;
    let s = 0;
    if (alvo === q) s = 100;
    else if (alvo.startsWith(q)) s = 90;
    else if (alvo.split(/[\s\-/·]+/).some((p) => p.startsWith(q))) s = 75;
    else if (alvo.includes(q)) s = 60;
    else if (q.split(/\s+/).every((p) => p && alvo.includes(p))) s = 50;
    else {
      let i = 0;
      for (const c of alvo) if (c === q[i]) i++;
      if (i === q.length && q.length >= 3) s = 25;
    }
    melhor = Math.max(melhor, s * peso);
  }
  return melhor;
}

export type Entrada = { id: string; grupo: string; nome: string; dica?: string; palavras?: string; atalho?: string; executar: () => void };

export function filtrar<T extends { nome: string; dica?: string; palavras?: string; grupo: string }>(itens: T[], consulta: string, max = 40): T[] {
  if (!consulta.trim()) return itens.slice(0, max);
  return itens
    .map((i, ordem) => ({ i, s: Math.max(pontuar(consulta, i.nome, `${i.palavras ?? ""} ${i.dica ?? ""} ${i.grupo}`)), ordem }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.ordem - b.ordem)
    .slice(0, max)
    .map((x) => x.i);
}
