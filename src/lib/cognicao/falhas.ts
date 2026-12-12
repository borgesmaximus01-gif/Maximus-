import type { CausaFalha, ErroObs, Estrategia, Executor, ResultadoExecucao, Tentativa } from "./tipos";

/**
 * Separa a CAUSA de uma falha antes de tentar de novo: tentar de novo só adianta contra falha passageira (infraestrutura);
 * contra as outras, repetir a mesma coisa repete o erro. Regras de texto, em ordem; sem pista, usa a origem do erro.
 */
export function classificarFalha(e: ErroObs): CausaFalha {
  const m = e.mensagem;
  if (e.status === 401 || e.status === 403 || /permiss|forbidden|unauthori[sz]ed|acesso negado|permission denied/i.test(m)) return "permissao";
  if ((e.status !== undefined && (e.status === 408 || e.status === 429 || e.status >= 500)) || /ETIMEDOUT|ECONNRESET|ECONNREFUSED|ENOTFOUND|timed? ?out|unavailable|rate ?limit|cota|fora do ar|network/i.test(m)) return "infraestrutura";
  if (/ordem das etapas|depend[eê]ncia n[aã]o satisfeita|ainda n[aã]o (?:existe|foi criad)|etapas? (?:faltando|na ordem errada)/i.test(m)) return "planejamento";
  if (/mal interpret|n[aã]o era o pedido|o pedido era|requisito .{0,30}(?:mal|incorret)/i.test(m)) return "interpretacao";
  if (e.origem === "ferramenta" && /argumento|argument|par[aâ]metro|schema|inv[aá]lid|desconhecid/i.test(m)) return "ferramenta";
  if (e.origem === "modelo" && /inexistente|n[aã]o existe|n[aã]o (?:a )?lista|n[aã]o possui|alucin|inventou|documenta[cç][aã]o/i.test(m)) return "conhecimento";
  if (/TypeError|ReferenceError|SyntaxError|RangeError|undefined|\bnull\b|\bat \S+:\d+/i.test(m)) return "implementacao";
  return { codigo: "implementacao", ferramenta: "ferramenta", rede: "infraestrutura", modelo: "interpretacao", usuario: "interpretacao" }[e.origem] as CausaFalha;
}

const mesmas = (a: Record<string, string>, b: Record<string, string>) => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};

/**
 * Próxima estratégia a tentar: só entra quem tem as precondições satisfeitas agora e NÃO falhou antes nas MESMAS condições.
 * Se uma condição relevante mudou (rede voltou, chave nova…), a mesma estratégia pode ser tentada de novo. Sem opção, devolve null:
 * é a hora de parar e pedir ajuda, não de repetir.
 */
export function proximaEstrategia(tentativas: Tentativa[], opcoes: Estrategia[], condicoesAtuais: Record<string, string>): string | null {
  for (const o of opcoes) {
    if (!Object.entries(o.condicoes).every(([k, v]) => condicoesAtuais[k] === v)) continue;
    if (tentativas.some((t) => t.estrategia === o.id && t.falhou && mesmas(t.condicoes, condicoesAtuais))) continue;
    return o.id;
  }
  return null;
}

/** Resumo curto do conteúdo (FNV-1a de 32 bits + tamanho): basta para notar que a mesma chave chegou com conteúdo diferente. */
export const resumo = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return `${h.toString(16)}:${s.length}`;
};

/** Chave guardada sem resumo do conteúdo (formato antigo): qualquer conteúdo conta como a mesma entrega. */
export const CORINGA = "*";

/**
 * Executor idempotente: a mesma chave com o mesmo conteúdo roda UMA vez (reconexão, reenvio, entrega repetida);
 * a mesma chave com conteúdo diferente é um CONFLITO (alguém reutilizou a chave) e não executa nem finge que é duplicata.
 */
export function criarExecutor(anteriores: Iterable<[string, string]> = []): Executor {
  const vistas = new Map<string, string>(anteriores);
  return {
    registro: () => [...vistas],
    executar(chave: string, carga: string): ResultadoExecucao {
      const r = resumo(carga);
      const antes = vistas.get(chave);
      if (antes === undefined) {
        vistas.set(chave, r);
        return "executado";
      }
      return antes === CORINGA || antes === r ? "duplicado" : "conflito";
    },
  };
}
