import { AGENTS } from "../agents";

/**
 * Os 53 agentes: Max + 26 especialistas nomeados (src/lib/agents.ts) + 26 auxiliares.
 * Auxiliares 01–05: Apogeu; 06–10: Royal; 11–15: Courage; 16–20: Spartacus; 21–25: Colosso; 26: Prime.
 */
export type Modelo = { p: "openrouter" | "nvidia" | "groq" | "gemini"; m: string };
export type Papel = { id: string; nome: string; area: string; missao: string; auxiliar: boolean; superior?: string };

const AUX: [string, string, string][] = [
  ["apogeu", "Posicionamento e proposta de valor", "Escreva e teste posicionamentos e propostas de valor com critérios explícitos."],
  ["apogeu", "Pesquisa de mercado", "Estruture perguntas, fontes e hipóteses de mercado; separe fato de estimativa e cite a fonte pedida."],
  ["apogeu", "Preço e margem", "Monte tabelas de preço e margem com as premissas à vista, sem inventar números de mercado."],
  ["apogeu", "Concorrência", "Compare concorrentes por critérios verificáveis e liste o que ainda precisa ser confirmado."],
  ["apogeu", "Nichos e ofertas", "Proponha nichos e ofertas candidatas, com o risco e o teste mais barato de cada uma."],
  ["royal", "Roteiros", "Escreva roteiros de vídeo e conteúdo prontos para gravar, honestos e sem promessas falsas."],
  ["royal", "Calendário editorial", "Monte calendários editoriais com tema, formato, objetivo e métrica por peça."],
  ["royal", "Copy", "Redija textos persuasivos honestos, com variações para teste A/B."],
  ["royal", "SEO e descoberta", "Proponha títulos, descrições e palavras-chave com a intenção de busca de cada uma."],
  ["royal", "Revisão de marca", "Revise peças quanto à identidade (preto, dourado, tom clássico e tecnológico) e a direitos autorais."],
  ["courage", "Scripts de venda", "Escreva scripts de venda éticos, com perguntas de descoberta."],
  ["courage", "Objeções", "Mapeie objeções reais e respostas honestas para cada uma."],
  ["courage", "Follow-up", "Planeje sequências de follow-up respeitosas, com limite de contatos."],
  ["courage", "Funil e CRM", "Desenhe etapas de funil e campos de CRM com a métrica de cada etapa."],
  ["courage", "Propostas comerciais", "Monte propostas comerciais claras, com escopo, prazo e premissas."],
  ["spartacus", "Perfil de cliente ideal", "Descreva o perfil de cliente ideal a partir de evidências fornecidas."],
  ["spartacus", "Listas de nichos", "Sugira onde encontrar clientes por fontes públicas e legítimas, sem coletar dados pessoais."],
  ["spartacus", "Mensagens de abordagem", "Escreva abordagens curtas, respeitosas e com opção de sair da lista."],
  ["spartacus", "Canais", "Compare canais de prospecção por custo, tempo e risco."],
  ["spartacus", "Qualificação", "Defina critérios de qualificação de leads, com o motivo de cada critério."],
  ["colosso", "E-books", "Estruture e escreva e-books originais, com índice e fontes citadas."],
  ["colosso", "Cursos", "Monte currículos de curso com objetivos, aulas e avaliação."],
  ["colosso", "Templates e planilhas", "Projete templates e planilhas úteis, com instruções de uso."],
  ["colosso", "Sites e páginas", "Planeje páginas de venda e sites com estrutura, texto e acessibilidade."],
  ["colosso", "Lançamento", "Monte checklists e cronogramas de lançamento de produto digital."],
  ["prime", "Triagem do backlog", "Priorize o backlog operacional por impacto, esforço e dependência, e aponte bloqueios."],
];

const pad = (n: number) => String(n).padStart(2, "0");

export const PAPEIS: Papel[] = [
  ...Object.entries(AGENTS).map(([id, a]) => ({ id, nome: a.name, area: a.area, missao: a.mission, auxiliar: false })),
  ...AUX.map(([superior, foco, missao], i) => ({
    id: `aux${pad(i + 1)}`,
    nome: `Auxiliar ${pad(i + 1)} · ${foco}`,
    area: AGENTS[superior].area,
    missao: `Auxiliar de ${AGENTS[superior].name}, foco em ${foco.toLowerCase()}. ${missao}`,
    auxiliar: true,
    superior,
  })),
];
export const PAPEL = Object.fromEntries(PAPEIS.map((p) => [p.id, p])) as Record<string, Papel>;
export const existe = (id: string) => Object.hasOwn(PAPEL, id);

/**
 * Modelos GRÁTIS conhecidos (custo R$ 0,00). Os pagos do catálogo (Kimi K3, DeepSeek V4 Pro, K2 Thinking no OpenRouter) ficam de fora.
 * Modelos de classes diferentes, para que agentes diferentes realmente pensem com modelos diferentes.
 */
export const MODELOS_GRATIS: Modelo[] = [
  { p: "openrouter", m: "nvidia/nemotron-3-ultra-550b-a55b:free" },
  { p: "groq", m: "openai/gpt-oss-120b" },
  { p: "openrouter", m: "inclusionai/ling-2.6-1t:free" },
  { p: "gemini", m: "gemini-flash-latest" },
  { p: "openrouter", m: "moonshotai/kimi-k2:free" },
  { p: "nvidia", m: "nvidia/nemotron-3-super-120b-a12b" },
  { p: "openrouter", m: "nvidia/nemotron-3-super-120b-a12b:free" },
  { p: "groq", m: "openai/gpt-oss-20b" },
  { p: "openrouter", m: "nvidia/nemotron-3.5-lightning:free" },
];
const PESADOS = new Set(["max", "invictus", "honor", "sentinela", "magno", "vulcanus", "maestro", "yasaf", "knight"]);

const h = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

/**
 * Cadeia de modelos de um agente: o principal (fixo por agente, para o seu "jeito de pensar" ser estável) e as reservas.
 * Pesados começam nos maiores; os demais se espalham pela lista; auxiliares ficam nos leves, com os grandes de reserva.
 */
export function cadeiaDoAgente(id: string): Modelo[] {
  const pool = PESADOS.has(id) ? MODELOS_GRATIS.slice(0, 5) : PAPEL[id]?.auxiliar ? MODELOS_GRATIS.slice(5) : MODELOS_GRATIS;
  const ini = h(id) % pool.length;
  const principal = pool[ini];
  const resto = MODELOS_GRATIS.filter((x) => x !== principal);
  return [principal, ...resto];
}
