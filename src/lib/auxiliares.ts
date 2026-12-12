import { AGENTS } from "./agents";

/**
 * Os 26 auxiliares do plano: Apogeu 01–05, Royal 06–10, Courage 11–15, Spartacus 16–20, Colosso 21–25 e Prime 26.
 * Cada um tem identidade, missão própria, ferramentas (sempre um subconjunto das do superior: menos ferramentas, menos erro),
 * hierarquia (responde ao superior, que revisa antes de qualquer entrega) e diário próprio (memória isolada).
 * O que o auxiliar produz é RASCUNHO para o superior: ele não publica, não envia e não decide nada sozinho.
 */
export type Auxiliar = {
  id: string; // aux01 … aux26
  n: number;
  nome: string;
  foco: string;
  superior: string;
  area: string;
  missao: string;
  ferramentas: string[];
  skill?: string;
};

type Linha = [superior: string, foco: string, missao: string, web: boolean];

export const TABELA: Linha[] = [
  ["apogeu", "Posicionamento e proposta de valor", "Escreva e teste posicionamentos e propostas de valor com critérios explícitos.", false],
  ["apogeu", "Pesquisa de mercado", "Estruture perguntas, fontes e hipóteses de mercado; separe fato de estimativa e cite a fonte pedida.", true],
  ["apogeu", "Preço e margem", "Monte tabelas de preço e margem com as premissas à vista, sem inventar números de mercado.", false],
  ["apogeu", "Concorrência", "Compare concorrentes por critérios verificáveis e liste o que ainda precisa ser confirmado.", true],
  ["apogeu", "Nichos e ofertas", "Proponha nichos e ofertas candidatas, com o risco e o teste mais barato de cada uma.", true],
  ["royal", "Roteiros", "Escreva roteiros de vídeo e conteúdo prontos para gravar, honestos e sem promessas falsas.", false],
  ["royal", "Calendário editorial", "Monte calendários editoriais com tema, formato, objetivo e métrica por peça.", false],
  ["royal", "Copy", "Redija textos persuasivos honestos, com variações para teste A/B.", false],
  ["royal", "SEO e descoberta", "Proponha títulos, descrições e palavras-chave com a intenção de busca de cada uma.", true],
  ["royal", "Revisão de marca", "Revise peças quanto à identidade (preto, dourado, tom clássico e tecnológico) e a direitos autorais.", false],
  ["courage", "Scripts de venda", "Escreva scripts de venda éticos, com perguntas de descoberta.", false],
  ["courage", "Objeções", "Mapeie objeções reais e respostas honestas para cada uma.", false],
  ["courage", "Follow-up", "Planeje sequências de follow-up respeitosas, com limite de contatos.", false],
  ["courage", "Funil e CRM", "Desenhe etapas de funil e campos de CRM com a métrica de cada etapa.", false],
  ["courage", "Propostas comerciais", "Monte propostas comerciais claras, com escopo, prazo e premissas.", false],
  ["spartacus", "Perfil de cliente ideal", "Descreva o perfil de cliente ideal a partir de evidências fornecidas.", false],
  ["spartacus", "Listas de nichos", "Sugira onde encontrar clientes por fontes públicas e legítimas, sem coletar dados pessoais.", true],
  ["spartacus", "Mensagens de abordagem", "Escreva abordagens curtas, respeitosas e com opção de sair da lista.", false],
  ["spartacus", "Canais", "Compare canais de prospecção por custo, tempo e risco.", true],
  ["spartacus", "Qualificação", "Defina critérios de qualificação de leads, com o motivo de cada critério.", false],
  ["colosso", "E-books", "Estruture e escreva e-books originais, com índice e fontes citadas.", true],
  ["colosso", "Cursos", "Monte currículos de curso com objetivos, aulas e avaliação.", false],
  ["colosso", "Templates e planilhas", "Projete templates e planilhas úteis, com instruções de uso.", false],
  ["colosso", "Sites e páginas", "Planeje páginas de venda e sites com estrutura, texto e acessibilidade.", false],
  ["colosso", "Lançamento", "Monte checklists e cronogramas de lançamento de produto digital.", false],
  ["prime", "Triagem do backlog", "Priorize o backlog operacional por impacto, esforço e dependência, e aponte bloqueios.", false],
];

const pad = (n: number) => String(n).padStart(2, "0");
const BASE = ["calcular", "data_hora", "converter_markdown"];
const WEB = ["buscar_web", "ler_pagina"];

export const AUXILIARES: Auxiliar[] = TABELA.map(([superior, foco, missao, web], i) => {
  const sup = AGENTS[superior];
  return {
    id: `aux${pad(i + 1)}`,
    n: i + 1,
    nome: `Auxiliar ${pad(i + 1)} · ${foco}`,
    foco,
    superior,
    area: sup.area,
    missao: `Auxiliar de ${sup.name}, foco em ${foco.toLowerCase()}. ${missao} Você entrega um RASCUNHO ao seu superior (${sup.name}), que revisa e decide; você não publica, não envia mensagens e não assume compromissos. Se o pedido sair do seu foco, diga isso e devolva ao superior.`,
    ferramentas: web ? [...BASE, ...WEB] : BASE,
    skill: web ? "pesquisa" : "plano",
  };
});

export const AUXILIAR_IDS = AUXILIARES.map((a) => a.id);
export const AUXILIAR = Object.fromEntries(AUXILIARES.map((a) => [a.id, a])) as Record<string, Auxiliar>;
export const ehAuxiliar = (id: string) => Object.hasOwn(AUXILIAR, id);
export const auxiliaresDe = (superior: string) => AUXILIARES.filter((a) => a.superior === superior);
