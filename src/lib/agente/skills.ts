/**
 * Habilidades de engenharia do Max (inspiradas no método das "superpowers": explorar antes de criar, planejar, testar primeiro,
 * depurar pela causa, verificar antes de dizer que terminou). Texto próprio. Cada habilidade é só uma instrução que entra no
 * prompt quando o pedido combina; não há execução automática de código por trás delas.
 */
export type Skill = { id: string; nome: string; gatilho: RegExp; instrucoes: string };

export const SKILLS: Skill[] = [
  {
    id: "explorar",
    nome: "Explorar antes de criar",
    gatilho: /\b(criar|crie|construir|construa|implementar|implemente|desenvolver|projetar|ideia|funcionalidade|feature|novo recurso)\b/i,
    instrucoes: "Antes de propor solução: esclareça o objetivo real, liste restrições e critérios de sucesso, apresente 2 ou 3 caminhos com custo e risco, recomende um e diga por quê. Só então detalhe.",
  },
  {
    id: "plano",
    nome: "Plano em passos pequenos",
    gatilho: /\b(plano|planej|roteiro|etapas|passo a passo|cronograma|arquitetura)\b/i,
    instrucoes: "Quebre o trabalho em passos pequenos e verificáveis. Para cada passo: o que muda, onde, como confirmar que deu certo. Ordene por dependência. Marque o que é incerto e como reduzir a incerteza.",
  },
  {
    id: "teste-primeiro",
    nome: "Teste primeiro",
    gatilho: /\b(teste|tdd|cobertura|regress[aã]o|garantir que funciona)\b/i,
    instrucoes: "Escreva primeiro o teste que falha e descreva por que falha. Depois o mínimo de código para passar. Depois refatore sem mudar o comportamento. Inclua casos de borda e de erro, não só o caminho feliz.",
  },
  {
    id: "depurar",
    nome: "Depuração pela causa",
    gatilho: /\b(erro|bug|falha|quebrou|n[aã]o funciona|exception|stack ?trace|travou|depurar|debug)\b/i,
    instrucoes: "Não conserte por palpite. Reproduza, leia a mensagem inteira, formule hipóteses, teste uma de cada vez, ache a causa raiz, corrija nela e confirme que o sintoma sumiu sem criar outro. Se não reproduzir, diga.",
  },
  {
    id: "revisar",
    nome: "Revisão de código",
    gatilho: /\b(revis(?:ar|ão)|review|code review|melhorar este c[oó]digo|refator)\b/i,
    instrucoes: "Revise por correção, segurança (entrada não confiável, segredos, injeção), tratamento de erro, desempenho e clareza. Liste achados por gravidade, cite linha ou trecho, e proponha a correção. Não elogie por educação nem invente problema.",
  },
  {
    id: "impacto",
    nome: "Impacto de mudança",
    gatilho: /\b(impacto|depend[eê]ncias?|quem usa|onde (?:é|e) usad[oa]|refer[eê]ncias|grafo|renomear)\b/i,
    instrucoes: "Use a ferramenta analisar_codigo para achar definição, chamadores e dependentes antes de opinar sobre uma mudança. Diga o que pode quebrar, o que a análise não enxerga (nomes dinâmicos, reflexão) e como testar.",
  },
  {
    id: "pesquisa",
    nome: "Pesquisa com fontes",
    gatilho: /\b(pesquis|fonte|evid[eê]ncia|compare|compara[cç][aã]o|estado da arte|o que (?:é|e) |documenta[cç][aã]o|vers[aã]o mais recente)\b/i,
    instrucoes: "Busque em mais de uma fonte, abra as páginas (não confie só no trecho da busca), compare, aponte contradições e cite o endereço de cada afirmação importante. O que não foi confirmado vai marcado como hipótese. Nunca invente citação.",
  },
  {
    id: "verificar",
    nome: "Verificar antes de concluir",
    gatilho: /\b(verifique|confira|valide|confirme|tem certeza|est[aá] correto)\b/i,
    instrucoes: "Antes de afirmar que está pronto ou correto, execute a verificação (cálculo, teste, leitura da fonte) e mostre a evidência. Se não deu para verificar, diga exatamente o que ficou sem verificar.",
  },
];

export const skillPorId = (id: string): Skill | undefined => SKILLS.find((s) => s.id === id);

/** Até duas habilidades que combinam com o pedido (ou a escolhida à mão). */
export function escolherSkills(pedido: string, manual?: string): Skill[] {
  if (manual) {
    const s = skillPorId(manual);
    return s ? [s] : [];
  }
  return SKILLS.filter((s) => s.gatilho.test(pedido)).slice(0, 2);
}

export const blocoSkills = (skills: Skill[]): string => (skills.length ? "Métodos a seguir neste pedido:\n" + skills.map((s) => `• ${s.nome}: ${s.instrucoes}`).join("\n") : "");
