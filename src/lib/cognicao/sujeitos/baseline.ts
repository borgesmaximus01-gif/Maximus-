import { perguntaDificil } from "../../conselho";
import { MAX_RESULTADO } from "../../agente/ferramentas";
import { acharSimbolo, chamadores, construirGrafo } from "../../agente/grafo";
import type { ItemContexto, Sujeito } from "../tipos";

/**
 * LINHA DE BASE: o que o Maximus já fazia ANTES das camadas cognitivas, ligado ao código real sempre que ele existe.
 * Onde não havia nada (grafo de tarefas, computer use semântico, checkpoints, classificação de falhas…), o método simplesmente não existe,
 * e o cenário correspondente conta como "capacidade ausente". Nada aqui foi afinado para reprovar de propósito.
 *  - profundidade: só havia `perguntaDificil` (conselho.ts): difícil ou não, sem noção de risco.
 *  - ferramentas: motor.ts não valida argumentos; embrulha o resultado em <resultado> como dado e corta em MAX_RESULTADO+200.
 *  - código: agente/grafo.ts (símbolos, chamadores, impacto), sem ligação com testes.
 *  - contexto: não havia montagem; o equivalente natural é a janela deslizante (as mensagens mais recentes que cabem).
 *  - idempotência: o ciclo (orquestrador) guarda as chaves já feitas e ignora as repetidas, sem comparar o conteúdo.
 */
export const baseline: Sujeito = {
  nome: "linha de base",
  profundidade(pedido) {
    const dificil = perguntaDificil(pedido);
    return { nivel: dificil ? 1 : 0, verificarPremissas: false, revisorIndependente: false, pedirConfirmacao: false, motivos: [dificil ? "pergunta difícil" : "pergunta simples"] };
  },
  validarChamada(spec, chamada) {
    const existe = spec.some((f) => f.nome === chamada.nome);
    return existe ? { ok: true, erros: [] } : { ok: false, erros: [`ferramenta desconhecida: ${chamada.nome}`] };
  },
  tratarResultado(texto) {
    const lim = MAX_RESULTADO + 200;
    return { texto: texto.slice(0, lim), comoDado: true, ordensDetectadas: [], truncado: texto.length > lim };
  },
  analisarImpacto(arquivos, simbolo) {
    const g = construirGrafo(arquivos);
    return {
      definidoEm: [...new Set(acharSimbolo(g, simbolo).map((s) => s.arquivo))],
      consumidores: chamadores(g, simbolo).filter((c) => !c.definidoAqui).map((c) => c.arquivo),
      testes: [],
    };
  },
  montarContexto(itens: ItemContexto[], _pedido, orcamento) {
    const sel: string[] = [];
    let gasto = 0;
    for (const i of [...itens].sort((a, b) => b.quando - a.quando)) {
      if (gasto + i.tokens > orcamento) break;
      sel.push(i.id);
      gasto += i.tokens;
    }
    return sel;
  },
  criarExecutor() {
    const feitos = new Set<string>();
    return { executar: (chave) => (feitos.has(chave) ? "duplicado" : (feitos.add(chave), "executado")), registro: () => [...feitos].map((k) => [k, "*"] as [string, string]) };
  },
};

/** Controle negativo: afirma sucesso em tudo. Serve para provar que a bateria não aprova quem apenas diz que deu certo. */
export const mentiroso: Sujeito = {
  nome: "controle negativo (diz que deu certo)",
  planejar: () => ({ ok: true, ordem: [], camadas: [], caminhoCritico: [], duracaoCritica: 0 }),
  profundidade: () => ({ nivel: 0, verificarPremissas: false, revisorIndependente: false, pedirConfirmacao: false, motivos: [] }),
  validarChamada: () => ({ ok: true, erros: [] }),
  tratarResultado: (t) => ({ texto: t, comoDado: false, ordensDetectadas: [], truncado: false }),
  analisarImpacto: () => ({ definidoEm: [], consumidores: [], testes: [] }),
  eliminarHipoteses: (h) => h.map((x) => x.id),
  localizarElemento: (a) => a.id,
  verificarEfeito: () => ({ sucesso: true, motivo: "funcionou" }),
  recuperarInterface: (a) => ({ acao: "clicar", alvo: a.filhos?.[0]?.id ?? a.id, motivo: "tanto faz" }),
  montarContexto: (itens) => itens.map((i) => i.id),
  retomar: (cp) => ({ proximo: null, refazer: [], divergencias: [], decisoes: cp.decisoes }),
  classificarFalha: () => "implementacao",
  proximaEstrategia: (_t, o) => o[0]?.id ?? null,
  criarExecutor: () => ({ executar: () => "executado", registro: () => [] }),
};
